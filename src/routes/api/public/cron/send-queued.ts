import { createFileRoute } from "@tanstack/react-router";

// Sends queued lead replies (comment campaigns with a random delay) and runs
// due AI lead analyses (insights.server).
// Scheduled every minute by pg_cron (SQL in src/lib/scheduled-jobs.ts).
// Each run keeps polling for ~50 seconds so a 20-60 s delay lands within a
// few seconds of its target instead of waiting for the next minute.
const RUN_FOR_MS = 50_000;
const POLL_EVERY_MS = 5_000;
// Lovable cancels a scheduled request after a few seconds: one small pass,
// and the AI work runs from /api/public/cron/analyze instead.
const QUICK_BATCH = 3;

async function handle({ request }: { request: Request }): Promise<Response> {
  const { identifyCronCaller } = await import("@/lib/cron-auth.server");
  const caller = await identifyCronCaller(request);
  if (caller instanceof Response) return caller;

  const [{ supabaseAdmin }, { sendDueLeads }, { runDueAnalyses }] = await Promise.all([
    import("@/integrations/supabase/client.server"),
    import("@/lib/automation/leads.server"),
    import("@/lib/automation/insights.server"),
  ]);

  // Tells the Setup page the job is arriving. Never block replies on it.
  const { error: beatError } = await supabaseAdmin
    .from("job_heartbeats")
    .upsert({ job: "send-queued", last_run_at: new Date().toISOString() });
  if (beatError) console.error("[cron/send-queued] heartbeat failed", beatError.message);

  if (caller === "lovable") {
    try {
      return Response.json({ sent: await sendDueLeads(supabaseAdmin, QUICK_BATCH) });
    } catch (err) {
      console.error("[cron/send-queued] failed", err);
      return new Response(err instanceof Error ? err.message : "Failed", { status: 500 });
    }
  }

  const deadline = Date.now() + RUN_FOR_MS;
  let sent = 0;
  let analysed = 0;
  try {
    for (;;) {
      sent += await sendDueLeads(supabaseAdmin);
      // A failed analysis must not stop the reply loop.
      try {
        analysed += await runDueAnalyses(supabaseAdmin);
      } catch (err) {
        console.error("[cron/send-queued] analyses failed", err);
      }
      if (Date.now() + POLL_EVERY_MS > deadline) break;
      await new Promise((resolve) => setTimeout(resolve, POLL_EVERY_MS));
    }
  } catch (err) {
    console.error("[cron/send-queued] failed", err);
    return new Response(err instanceof Error ? err.message : "Failed", { status: 500 });
  }
  return Response.json({ sent, analysed });
}

// Lovable's scheduled jobs do not document their HTTP method, so accept both.
export const Route = createFileRoute("/api/public/cron/send-queued")({
  server: { handlers: { GET: handle, POST: handle } },
});
