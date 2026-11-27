import { createServerFn } from "@tanstack/react-start";

import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AI_MODELS, MAX_SYSTEM_PROMPT } from "./ai/models";
import type { InstagramMedia } from "./instagram/provider.server";

export type ConnectedAccount = {
  id: string;
  ig_user_id: string;
  username: string;
  status: string;
  token_expires_at: string | null;
  connected_at: string;
  ai_enabled: boolean;
  ai_system_prompt: string | null;
  ai_model: string;
};

const ACCOUNT_COLUMNS =
  "id, ig_user_id, username, status, token_expires_at, connected_at, ai_enabled, ai_system_prompt, ai_model";

// Every Instagram account the user linked, oldest first (stable order for the
// account switcher). Disconnected ones are kept so their history stays visible.
export const listConnectedAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ConnectedAccount[]> => {
    const { data, error } = await context.supabase
      .from("instagram_accounts")
      .select(ACCOUNT_COLUMNS)
      .eq("user_id", context.userId)
      .neq("status", "disconnected")
      .order("connected_at", { ascending: true });

    if (error) throw new Error(error.message);
    return data ?? [];
  });

// addAnother asks Instagram to show its login screen again, so a different
// account than the one signed in in this browser can be linked.
export const startInstagramConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ addAnother: z.boolean().optional() }).parse(data ?? {}),
  )
  .handler(async ({ data, context }): Promise<{ url: string }> => {
    const [{ signState }, { getInstagramProvider }] = await Promise.all([
      import("@/lib/crypto.server"),
      import("./instagram/provider.server"),
    ]);
    const provider = await getInstagramProvider();
    return {
      url: provider.getAuthorizeUrl(signState(context.userId), {
        forceReauth: data.addAnother === true,
      }),
    };
  });

export const disconnectInstagram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ account_id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { error } = await context.supabase
      .from("instagram_accounts")
      .update({ status: "disconnected", updated_at: new Date().toISOString() })
      .eq("id", data.account_id)
      .eq("user_id", context.userId);

    if (error) throw new Error(error.message);
    return { ok: true };
  });

const aiSettingsSchema = z.object({
  account_id: z.string().uuid(),
  ai_enabled: z.boolean(),
  ai_system_prompt: z.string().trim().max(MAX_SYSTEM_PROMPT),
  ai_model: z.enum(AI_MODELS.map((m) => m.id) as [string, ...string[]]),
});

// AI replies answer DMs that match no campaign. Settings live on the account
// row; RLS + column grants keep them per user.
export const updateAiSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => aiSettingsSchema.parse(data))
  .handler(async ({ data, context }): Promise<ConnectedAccount> => {
    const { account_id, ai_system_prompt, ...fields } = data;
    const { data: updated, error } = await context.supabase
      .from("instagram_accounts")
      .update({
        ...fields,
        ai_system_prompt: ai_system_prompt === "" ? null : ai_system_prompt,
        updated_at: new Date().toISOString(),
      })
      .eq("id", account_id)
      .eq("user_id", context.userId)
      .select(ACCOUNT_COLUMNS)
      .single();

    if (error) throw new Error(error.message);
    return updated;
  });

// Mock mode exposes dev-only tools (Simulate). Production hides them.
export const getAppMode = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ mock: boolean }> => {
    const { isInstagramMock } = await import("./instagram/provider.server");
    return { mock: isInstagramMock() };
  });

export const getAiStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ configured: boolean }> => {
    const { isAiConfigured } = await import("./ai/reply.server");
    return { configured: isAiConfigured() };
  });

export const listAccountMedia = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ account_id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<InstagramMedia[]> => {
    // access_token_enc is not readable by the authenticated role (column
    // grants), so the token is fetched with the service role, scoped to the user.
    const [{ supabaseAdmin }, { decryptToken }, { getInstagramProvider }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/crypto.server"),
      import("./instagram/provider.server"),
    ]);
    const { data: account, error } = await supabaseAdmin
      .from("instagram_accounts")
      .select("ig_user_id, access_token_enc, status")
      .eq("id", data.account_id)
      .eq("user_id", context.userId)
      .eq("status", "active")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!account) throw new Error("No connected Instagram account.");

    const provider = await getInstagramProvider();
    return provider.listMedia(decryptToken(account.access_token_enc), account.ig_user_id);
  });

export const getWebhookInfo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ webhookUrl: string; verifyToken: string }> => {
    // The verify token is app-wide, so it is only served in mock mode.
    const { isInstagramMock } = await import("./instagram/provider.server");
    if (!isInstagramMock()) throw new Error("Not available.");
    const base = process.env["APP_URL"] ?? "http://localhost:8080";
    return {
      webhookUrl: `${base}/api/webhooks/instagram`,
      verifyToken: process.env["INSTAGRAM_VERIFY_TOKEN"] ?? "",
    };
  });
