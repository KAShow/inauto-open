// Setup page: tells the instance owner what is still missing. Secret values are
// never returned, except the webhook verify token, which the owner has to paste
// into Meta.
import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isAppOrigin, isRecentRun } from "@/lib/scheduled-jobs";

export type SetupStatus =
  | { isOwner: false }
  | {
      isOwner: true;
      mock: boolean;
      appUrl: string | null;
      hasAppId: boolean;
      hasAppSecret: boolean;
      unifiedLogin: boolean;
      hasEncryptionKey: boolean;
      verifyToken: string | null;
      jobsReady: boolean;
      complete: boolean;
    };

// Only an https origin counts: Meta and the scheduled jobs cannot use anything else.
function readAppUrl(): string | null {
  const raw = (process.env["APP_URL"] ?? "").trim().replace(/\/+$/, "");
  return isAppOrigin(raw) ? raw : null;
}

async function ownerClient(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("is_instance_owner", { uid: userId });
  if (error) throw new Error(error.message);
  return data === true ? supabaseAdmin : null;
}

export const getSetupStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SetupStatus> => {
    const admin = await ownerClient(context.userId);
    if (!admin) return { isOwner: false };

    const appUrl = readAppUrl();
    // True only if the every-minute job really reached the app recently.
    const { data: beat, error } = await admin
      .from("job_heartbeats")
      .select("last_run_at")
      .eq("job", "send-queued")
      .maybeSingle();
    if (error) console.error("[setup] could not read job heartbeat", error.message);
    const jobsReady = isRecentRun(beat?.last_run_at, Date.now());

    const status = {
      isOwner: true as const,
      mock: process.env["INSTAGRAM_MOCK"] === "true",
      appUrl,
      hasAppId: Boolean(process.env["INSTAGRAM_APP_ID"]),
      hasAppSecret: Boolean(process.env["INSTAGRAM_APP_SECRET"]),
      // Needed by Meta apps created recently (Unified login only).
      unifiedLogin: Boolean(process.env["INSTAGRAM_CONFIG_ID"]),
      // Same rule as crypto.server.ts: 32 bytes, base64.
      hasEncryptionKey:
        Buffer.from(process.env["TOKEN_ENCRYPTION_KEY"] ?? "", "base64").length === 32,
      verifyToken: process.env["INSTAGRAM_VERIFY_TOKEN"] || null,
      jobsReady,
    };
    const complete =
      !status.mock &&
      status.appUrl !== null &&
      status.hasAppId &&
      status.hasAppSecret &&
      status.hasEncryptionKey &&
      status.verifyToken !== null &&
      status.jobsReady;
    return { ...status, complete };
  });
