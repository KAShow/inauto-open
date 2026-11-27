import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { asButtons, type FlowButton, MAX_BUTTONS } from "@/lib/automation/flow";

export type BroadcastAudience = "recent" | "all";

export type Broadcast = {
  id: string;
  account_id: string;
  name: string;
  message: { text: string; buttons?: FlowButton[] };
  audience: BroadcastAudience;
  status: string;
  total_count: number;
  sent_count: number;
  failed_count: number;
  created_at: string;
  sent_at: string | null;
};

// Meta's standard messaging window: a business may DM a person within 24h of
// that person's last message. Broadcasts only target that window; older rows
// saved with audience "all" are sent to recent contacts too.
export const RECENT_WINDOW_HOURS = 24;
export const MAX_RECIPIENTS = 500;
// Recipients per request. Each send is one outbound call, so small batches keep
// a request well under Cloudflare Workers' subrequest and time limits.
export const BATCH_SIZE = 25;

const BROADCAST_COLUMNS =
  "id, account_id, name, message, audience, status, total_count, sent_count, failed_count, created_at, sent_at";

type BroadcastRow = Omit<Broadcast, "message" | "audience"> & {
  message: unknown;
  audience: string;
};

function toBroadcast(row: BroadcastRow): Broadcast {
  const raw = (row.message ?? {}) as Record<string, unknown>;
  const buttons = asButtons(raw["buttons"]);
  return {
    ...row,
    audience: row.audience === "all" ? "all" : "recent",
    message: {
      text: typeof raw["text"] === "string" ? raw["text"] : "",
      ...(buttons.length ? { buttons } : {}),
    },
  };
}

export const listBroadcasts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Broadcast[]> => {
    const { data, error } = await context.supabase
      .from("broadcasts")
      .select(BROADCAST_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) throw new Error(error.message);
    return ((data ?? []) as BroadcastRow[]).map(toBroadcast);
  });

const createSchema = z.object({
  account_id: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  text: z.string().trim().min(1).max(1000),
  buttons: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(20),
        url: z.string().trim().url().max(500),
      }),
    )
    .max(MAX_BUTTONS)
    .optional(),
  audience: z.literal("recent"),
});

export const createBroadcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => createSchema.parse(data))
  .handler(async ({ data, context }): Promise<Broadcast> => {
    const { data: created, error } = await context.supabase
      .from("broadcasts")
      .insert({
        user_id: context.userId,
        account_id: data.account_id,
        name: data.name,
        audience: data.audience,
        message: { text: data.text, ...(data.buttons?.length ? { buttons: data.buttons } : {}) },
      })
      .select(BROADCAST_COLUMNS)
      .single();

    if (error) throw new Error(error.message);
    return toBroadcast(created as BroadcastRow);
  });

export const deleteBroadcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { error } = await context.supabase
      .from("broadcasts")
      .delete()
      .eq("id", data.id)
      .neq("status", "sending");

    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Counts who would receive a broadcast before it is sent.
export const previewAudience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ account_id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<{ count: number }> => {
    const { count, error } = await context.supabase
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("account_id", data.account_id)
      .gte("last_seen_at", recentCutoff());
    if (error) throw new Error(error.message);
    return { count: count ?? 0 };
  });

function recentCutoff(): string {
  return new Date(Date.now() - RECENT_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
}

export type BroadcastBatchResult = { broadcast: Broadcast; done: boolean };

// Sends the next batch of a broadcast. The first call claims the draft
// (status -> sending) and fixes total_count; the client keeps calling until
// `done`. Recipients already logged for this broadcast are skipped, so a
// closed tab can resume where it stopped.
export const sendBroadcastBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<BroadcastBatchResult> => {
    const { data: broadcastRow, error: loadError } = await context.supabase
      .from("broadcasts")
      .select(BROADCAST_COLUMNS)
      .eq("id", data.id)
      .single();
    if (loadError) throw new Error(loadError.message);
    let broadcast = toBroadcast(broadcastRow as BroadcastRow);
    if (broadcast.status === "sent") throw new Error("This broadcast was already sent.");
    if (broadcast.status === "failed") {
      throw new Error("This broadcast failed. Create a new one to send again.");
    }
    if (broadcast.message.text.trim() === "") throw new Error("Broadcast text is empty.");

    // The token column is server-only, so the account is read with the service
    // role, still scoped to the signed-in user.
    const [{ supabaseAdmin }, { decryptToken }, { getInstagramProvider }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/crypto.server"),
      import("@/lib/instagram/provider.server"),
    ]);
    const { data: account, error: accountError } = await supabaseAdmin
      .from("instagram_accounts")
      .select("id, ig_user_id, access_token_enc, status")
      .eq("id", broadcast.account_id)
      .eq("user_id", context.userId)
      .single();
    if (accountError || !account) {
      throw new Error(accountError?.message ?? "Instagram account not found.");
    }
    if (account.status !== "active") {
      throw new Error("Instagram account is not active. Reconnect it in Settings.");
    }

    const loadAudience = () =>
      context.supabase
        .from("contacts")
        .select("id, igsid")
        .eq("account_id", account.id)
        .gte("last_seen_at", recentCutoff())
        .order("last_seen_at", { ascending: false })
        .limit(MAX_RECIPIENTS);

    if (broadcast.status === "draft") {
      // Claim the draft so two tabs cannot both start the broadcast.
      const { data: recipients, error: countError } = await loadAudience();
      if (countError) throw new Error(countError.message);
      const { data: claimed, error: claimError } = await context.supabase
        .from("broadcasts")
        .update({ status: "sending", total_count: (recipients ?? []).length })
        .eq("id", broadcast.id)
        .eq("status", "draft")
        .select(BROADCAST_COLUMNS);
      if (claimError) throw new Error(claimError.message);
      const first = claimed?.[0];
      if (!first) throw new Error("This broadcast is already sending.");
      broadcast = toBroadcast(first as BroadcastRow);
    }

    const [audience, attemptedLogs] = await Promise.all([
      loadAudience(),
      context.supabase
        .from("automation_logs")
        .select("contact_id")
        .eq("broadcast_id", broadcast.id),
    ]);
    if (audience.error) throw new Error(audience.error.message);
    if (attemptedLogs.error) throw new Error(attemptedLogs.error.message);

    const attempted = new Set((attemptedLogs.data ?? []).map((r) => r.contact_id));
    const remainingSlots = Math.max(0, broadcast.total_count - attempted.size);
    const batch = (audience.data ?? [])
      .filter((c) => !attempted.has(c.id))
      .slice(0, Math.min(BATCH_SIZE, remainingSlots));

    const provider = await getInstagramProvider();
    const token = decryptToken(account.access_token_enc);
    const message = {
      text: broadcast.message.text,
      ...(broadcast.message.buttons?.length ? { buttons: broadcast.message.buttons } : {}),
    };

    const conversation = await import("@/lib/automation/conversation.server");
    let sent = 0;
    let failed = 0;
    const logs = [];
    for (const contact of batch) {
      let error: string | null = null;
      // Recorded before sending so its echo is recognised as the automation's.
      const outgoing = await conversation.recordOutgoing(
        supabaseAdmin,
        { userId: context.userId, accountId: account.id, contactId: contact.id },
        message.text,
      );
      try {
        const result = await provider.sendDm(token, account.ig_user_id, contact.igsid, message);
        await conversation.confirmOutgoing(supabaseAdmin, outgoing, result.messageId);
        sent += 1;
      } catch (err) {
        await conversation.discardOutgoing(supabaseAdmin, outgoing);
        failed += 1;
        error = (err instanceof Error ? err.message : "Unknown provider error.").slice(0, 500);
      }
      logs.push({
        user_id: context.userId,
        account_id: account.id,
        contact_id: contact.id,
        broadcast_id: broadcast.id,
        event_type: "broadcast",
        status: error ? "failed" : "sent",
        payload: { broadcastId: broadcast.id, reply_text: message.text },
        error,
      });
    }
    if (logs.length) {
      const { error: insertError } = await context.supabase.from("automation_logs").insert(logs);
      if (insertError) throw new Error(insertError.message);
    }

    // Done when the batch came back short: everyone reachable was attempted.
    const done =
      batch.length < BATCH_SIZE || attempted.size + batch.length >= broadcast.total_count;
    const sentCount = broadcast.sent_count + sent;
    const failedCount = broadcast.failed_count + failed;
    const { data: updated, error: updateError } = await context.supabase
      .from("broadcasts")
      .update({
        sent_count: sentCount,
        failed_count: failedCount,
        ...(done
          ? {
              status: sentCount === 0 && failedCount > 0 ? "failed" : "sent",
              total_count: sentCount + failedCount,
              sent_at: new Date().toISOString(),
            }
          : {}),
      })
      .eq("id", broadcast.id)
      .select(BROADCAST_COLUMNS)
      .single();
    if (updateError) throw new Error(updateError.message);
    return { broadcast: toBroadcast(updated as BroadcastRow), done };
  });
