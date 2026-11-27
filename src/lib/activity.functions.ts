import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type Contact = {
  id: string;
  igsid: string;
  username: string | null;
  first_seen_at: string;
  last_seen_at: string;
  account_username: string | null;
};

export const listContacts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Contact[]> => {
    const { data, error } = await context.supabase
      .from("contacts")
      .select("id, igsid, username, first_seen_at, last_seen_at, instagram_accounts(username)")
      .order("last_seen_at", { ascending: false })
      .limit(200);

    if (error) throw new Error(error.message);
    return (
      (data ?? []) as Array<{
        id: string;
        igsid: string;
        username: string | null;
        first_seen_at: string;
        last_seen_at: string;
        instagram_accounts: { username: string } | null;
      }>
    ).map((row) => ({
      id: row.id,
      igsid: row.igsid,
      username: row.username,
      first_seen_at: row.first_seen_at,
      last_seen_at: row.last_seen_at,
      account_username: row.instagram_accounts?.username ?? null,
    }));
  });

export type AutomationLog = {
  id: string;
  event_type: string;
  status: string;
  error: string | null;
  created_at: string;
  campaign_name: string | null;
  contact_username: string | null;
  account_username: string | null;
};

const logStatusSchema = z.enum(["received", "matched", "sent", "failed", "skipped"]);

export const listLogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({ status: logStatusSchema.optional(), limit: z.number().min(1).max(100).default(50) })
      .parse(data),
  )
  .handler(async ({ data, context }): Promise<AutomationLog[]> => {
    let query = context.supabase
      .from("automation_logs")
      .select(
        "id, event_type, status, error, created_at, campaigns(name), contacts(username), instagram_accounts(username)",
      )
      .order("created_at", { ascending: false })
      .limit(data.limit);

    if (data.status) query = query.eq("status", data.status);

    const { data: logs, error } = await query;
    if (error) throw new Error(error.message);
    return (
      (logs ?? []) as Array<{
        id: string;
        event_type: string;
        status: string;
        error: string | null;
        created_at: string;
        campaigns: { name: string } | null;
        contacts: { username: string | null } | null;
        instagram_accounts: { username: string } | null;
      }>
    ).map((row) => ({
      id: row.id,
      event_type: row.event_type,
      status: row.status,
      error: row.error,
      created_at: row.created_at,
      campaign_name: row.campaigns?.name ?? null,
      contact_username: row.contacts?.username ?? null,
      account_username: row.instagram_accounts?.username ?? null,
    }));
  });

// Inbound event types the engine can run again. Broadcast rows are excluded:
// they are re-sent from the Broadcasts page.
export const RETRYABLE_EVENTS = [
  "comment",
  "message",
  "story_reply",
  "story_mention",
  "postback",
] as const;
type RetryableEvent = (typeof RETRYABLE_EVENTS)[number];

export function isRetryableLog(log: { status: string; event_type: string }): boolean {
  return (
    log.status === "failed" && (RETRYABLE_EVENTS as readonly string[]).includes(log.event_type)
  );
}

// Runs a failed event through the engine again, rebuilt from the stored log
// payload. The webhook is answered 200 before sending, so Meta never
// redelivers; this is the manual way to recover a lead (a private reply to a
// comment stays possible for 7 days).
export const retryFailedLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<{ status: string; reason?: string }> => {
    const { data: log, error } = await context.supabase
      .from("automation_logs")
      .select("id, status, event_type, account_id, payload")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!log || !isRetryableLog(log)) throw new Error("This event cannot be retried.");

    const payload = (log.payload ?? {}) as Record<string, unknown>;
    const str = (key: string): string | undefined => {
      const value = payload[key];
      return typeof value === "string" && value !== "" ? value : undefined;
    };
    const eventKey = str("eventKey");
    const fromId = str("fromId");
    if (!eventKey || !fromId || !log.account_id) throw new Error("This event cannot be retried.");

    const [{ supabaseAdmin }, { processInstagramEvent }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/automation/engine.server"),
    ]);
    const { data: account, error: accountError } = await supabaseAdmin
      .from("instagram_accounts")
      .select("ig_user_id")
      .eq("id", log.account_id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (accountError) throw new Error(accountError.message);
    if (!account) throw new Error("No connected Instagram account.");

    // Lead-mode first reply: resend from the lead itself. Re-running the
    // comment would stop at "already contacted"; the public reply is not
    // posted twice (public_reply_sent_at).
    const leadId = str("leadId");
    if (leadId && log.event_type === "comment") {
      const { data: claimed, error: claimError } = await supabaseAdmin
        .from("campaign_leads")
        .update({ status: "sending", updated_at: new Date().toISOString() })
        .eq("id", leadId)
        .eq("user_id", context.userId)
        .eq("status", "dm_failed")
        .select("id");
      if (claimError) throw new Error(claimError.message);
      if (!claimed?.length) throw new Error("This event cannot be retried.");
      const { sendLeadReply } = await import("@/lib/automation/leads.server");
      const leadResult = await sendLeadReply(supabaseAdmin, leadId);
      const { error: deleteError } = await supabaseAdmin
        .from("automation_logs")
        .delete()
        .eq("id", log.id)
        .eq("user_id", context.userId);
      if (deleteError) throw new Error(deleteError.message);
      return leadResult;
    }

    // Release the dedup key so the engine accepts the event again; two
    // concurrent retries still collapse into one (the second sees a duplicate).
    const { error: releaseError } = await supabaseAdmin
      .from("webhook_events")
      .delete()
      .eq("event_key", eventKey);
    if (releaseError) throw new Error(releaseError.message);

    const commentId = str("commentId");
    const mediaId = str("mediaId");
    const messageId = str("messageId");
    const storyId = str("storyId");
    const fromUsername = str("fromUsername");
    const postback = str("postback");
    const result = await processInstagramEvent({
      eventKey,
      trigger: log.event_type as RetryableEvent,
      accountIgUserId: account.ig_user_id,
      text: str("text") ?? "",
      fromId,
      ...(fromUsername ? { fromUsername } : {}),
      ...(commentId ? { commentId } : {}),
      ...(mediaId ? { mediaId } : {}),
      ...(messageId ? { messageId } : {}),
      ...(storyId ? { storyId } : {}),
      ...(postback ? { payload: postback } : {}),
    });

    // The engine logged the new outcome as its own row, so the old failure is
    // dropped; that also stops a delivered message from being retried twice.
    // Nothing is logged for a duplicate or an inactive account: keep the row.
    if (result.status !== "duplicate" && result.reason !== "unknown_account") {
      const { error: deleteError } = await supabaseAdmin
        .from("automation_logs")
        .delete()
        .eq("id", log.id)
        .eq("user_id", context.userId);
      if (deleteError) throw new Error(deleteError.message);
    }
    return result;
  });

export type DashboardStats = {
  sentToday: number;
  sentTotal: number;
  contacts: number;
};

// Exact counts via HEAD requests instead of deriving numbers from a page of logs.
export const getDashboardStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DashboardStats> => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [sentToday, sentTotal, contacts] = await Promise.all([
      context.supabase
        .from("automation_logs")
        .select("id", { count: "exact", head: true })
        .eq("status", "sent")
        .gte("created_at", startOfDay.toISOString()),
      context.supabase
        .from("automation_logs")
        .select("id", { count: "exact", head: true })
        .eq("status", "sent"),
      context.supabase.from("contacts").select("id", { count: "exact", head: true }),
    ]);

    const failed = [sentToday, sentTotal, contacts].find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);

    return {
      sentToday: sentToday.count ?? 0,
      sentTotal: sentTotal.count ?? 0,
      contacts: contacts.count ?? 0,
    };
  });
