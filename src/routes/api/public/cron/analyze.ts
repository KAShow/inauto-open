import { createFileRoute } from "@tanstack/react-router";

// Runs one due AI lead analysis (and AI reply). Only needed with schedulers
// that cut requests short (Lovable): the pg_cron send-queued run already does
// this in its loop.
async function handle({ request }: { request: Request }): Promise<Response> {
  const { authorizeCronRequest } = await import("@/lib/cron-auth.server");
  const unauthorized = await authorizeCronRequest(request);
  if (unauthorized) return unauthorized;

  const [{ supabaseAdmin }, { runDueAnalyses }] = await Promise.all([
    import("@/integrations/supabase/client.server"),
    import("@/lib/automation/insights.server"),
  ]);
  try {
    return Response.json({ analysed: await runDueAnalyses(supabaseAdmin, 1) });
  } catch (err) {
    console.error("[cron/analyze] failed", err);
    return new Response(err instanceof Error ? err.message : "Failed", { status: 500 });
  }
}

export const Route = createFileRoute("/api/public/cron/analyze")({
  server: { handlers: { GET: handle, POST: handle } },
});
