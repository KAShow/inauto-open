// The Setup page shows two ways to create the scheduled jobs, never run by the
// app itself:
// - Lovable: a chat message asking for Lovable Cloud scheduled jobs. Lovable
//   refuses pg_cron jobs that call the app, and cancels its own requests after
//   a few seconds, so the routes do short runs for it (identifyCronCaller).
// - Anywhere else: pg_cron SQL. send-queued then loops for ~50 s so delayed
//   replies land within seconds of their time.

// An https origin and nothing else. The value ends up inside SQL.
const APP_ORIGIN = /^https:\/\/[A-Za-z0-9.-]+(:[0-9]+)?$/;

// send-queued runs every minute; this long without a run means it stopped.
export const HEARTBEAT_MAX_AGE_MS = 5 * 60 * 1000;

export function isAppOrigin(value: string): boolean {
  return APP_ORIGIN.test(value);
}

export function isRecentRun(lastRunAt: string | null | undefined, now: number): boolean {
  if (!lastRunAt) return false;
  return now - Date.parse(lastRunAt) <= HEARTBEAT_MAX_AGE_MS;
}

function callRoute(appUrl: string, path: string): string {
  return `$job$
  SELECT net.http_get(
    url := '${appUrl}${path}',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (SELECT value FROM private.app_secrets WHERE name = 'cron')
    ),
    timeout_milliseconds := 65000
  );
$job$`;
}

// Safe to run more than once: cron.schedule() replaces a job with the same name.
// Contains no secret; the jobs read it from the database when they run.
export function scheduledJobsSql(appUrl: string): string {
  if (!isAppOrigin(appUrl)) throw new Error("Not an https origin.");
  return `-- InAuto scheduled jobs. Run this SQL exactly as written.
-- Do not replace it with another job system and do not change the app code.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS private.app_secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
REVOKE ALL ON private.app_secrets FROM PUBLIC, anon, authenticated;
INSERT INTO private.app_secrets (name, value)
VALUES ('cron', encode(extensions.gen_random_bytes(32), 'hex'))
ON CONFLICT (name) DO NOTHING;

SELECT cron.schedule('inauto-send-queued', '* * * * *', ${callRoute(appUrl, "/api/public/cron/send-queued")});

SELECT cron.schedule('inauto-refresh-instagram-tokens', '0 3 * * *', ${callRoute(appUrl, "/api/public/cron/refresh-tokens")});

SELECT cron.schedule('inauto-cleanup', '30 3 * * *', $job$
  DELETE FROM public.webhook_events WHERE received_at < now() - interval '7 days';
  DELETE FROM public.automation_logs WHERE created_at < now() - interval '90 days';
  DELETE FROM public.conversation_messages WHERE created_at < now() - interval '90 days';
$job$);
`;
}

// Pasted into Lovable's chat. Plain words: Lovable's agent creates the jobs.
export function lovableJobsMessage(appUrl: string): string {
  if (!isAppOrigin(appUrl)) throw new Error("Not an https origin.");
  return `Create these Lovable Cloud scheduled jobs for my published app. Use Lovable's own scheduled jobs, not pg_cron SQL. Do not change any application code: the routes already check LOVABLE_CRON_SECRET (src/lib/cron-auth.server.ts) and accept GET and POST.

- Every minute: ${appUrl}/api/public/cron/send-queued
- Every minute: ${appUrl}/api/public/cron/analyze
- Daily at 03:00 UTC: ${appUrl}/api/public/cron/refresh-tokens
- Daily at 03:30 UTC: ${appUrl}/api/public/cron/cleanup

Then wait for the jobs to run and tell me whether each one succeeded.`;
}
