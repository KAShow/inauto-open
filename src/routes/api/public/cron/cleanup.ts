import { createFileRoute } from "@tanstack/react-router";

// Deletes old rows so the idempotency and log tables stay small.
// Meta only retries a webhook for a few hours, so 7 days of dedup keys is
// plenty. The pg_cron setup deletes the same rows directly in SQL; this route
// is for hosts that schedule HTTP calls instead.
const WEBHOOK_EVENTS_DAYS = 7;
const AUTOMATION_LOGS_DAYS = 90;
const CONVERSATION_DAYS = 90;

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

async function handle({ request }: { request: Request }): Promise<Response> {
  const { authorizeCronRequest } = await import("@/lib/cron-auth.server");
  const unauthorized = await authorizeCronRequest(request);
  if (unauthorized) return unauthorized;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [events, logs, messages] = await Promise.all([
    supabaseAdmin
      .from("webhook_events")
      .delete({ count: "exact" })
      .lt("received_at", daysAgo(WEBHOOK_EVENTS_DAYS)),
    supabaseAdmin
      .from("automation_logs")
      .delete({ count: "exact" })
      .lt("created_at", daysAgo(AUTOMATION_LOGS_DAYS)),
    supabaseAdmin
      .from("conversation_messages")
      .delete({ count: "exact" })
      .lt("created_at", daysAgo(CONVERSATION_DAYS)),
  ]);
  const failed = events.error ?? logs.error ?? messages.error;
  if (failed) return new Response(failed.message, { status: 500 });
  return Response.json({
    webhookEvents: events.count ?? 0,
    automationLogs: logs.count ?? 0,
    conversationMessages: messages.count ?? 0,
  });
}

// Lovable's scheduled jobs do not document their HTTP method, so accept both.
export const Route = createFileRoute("/api/public/cron/cleanup")({
  server: { handlers: { GET: handle, POST: handle } },
});
