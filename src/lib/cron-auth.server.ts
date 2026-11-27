// Server-only: authorizes scheduled-job requests to /api/public/cron/*.
// Accepts either Lovable's managed LOVABLE_CRON_SECRET, or the secret that the
// database's own pg_cron jobs send (generated inside Postgres, never exposed;
// checked through the service-role-only verify_cron_secret() function).
export type CronCaller = "lovable" | "database";

export async function authorizeCronRequest(request: Request): Promise<Response | null> {
  const caller = await identifyCronCaller(request);
  return caller instanceof Response ? caller : null;
}

// Same check, but says which scheduler called: Lovable cancels its requests
// after a few seconds, so routes keep their work short for it.
export async function identifyCronCaller(request: Request): Promise<CronCaller | Response> {
  const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
  const lovableResult = await authenticateCronRequest(request);
  if (!lovableResult) return "lovable";

  const match = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "");
  const token = match?.[1];
  if (!token) return new Response("Unauthorized", { status: 401 });

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("verify_cron_secret", { token });
    if (!error && data === true) return "database";
  } catch (err) {
    console.error("[cron-auth] database secret check failed", err);
  }
  return new Response("Unauthorized", { status: 401 });
}
