import { createFileRoute } from "@tanstack/react-router";

// Refreshes Instagram long-lived tokens expiring within 7 days.
// Scheduled daily by pg_cron (SQL in src/lib/scheduled-jobs.ts); also
// accepts Lovable's LOVABLE_CRON_SECRET.
async function handle({ request }: { request: Request }): Promise<Response> {
  const { authorizeCronRequest } = await import("@/lib/cron-auth.server");
  const unauthorized = await authorizeCronRequest(request);
  if (unauthorized) return unauthorized;

  const [{ supabaseAdmin }] = await Promise.all([import("@/integrations/supabase/client.server")]);
  const [{ decryptToken, encryptToken }, { getInstagramProvider }] = await Promise.all([
    import("@/lib/crypto.server"),
    import("@/lib/instagram/provider.server"),
  ]);

  const threshold = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: accounts, error } = await supabaseAdmin
    .from("instagram_accounts")
    .select("id, access_token_enc")
    .eq("status", "active")
    .not("token_expires_at", "is", null)
    .lt("token_expires_at", threshold);
  if (error) return new Response(error.message, { status: 500 });

  const provider = await getInstagramProvider();
  let refreshed = 0;
  for (const account of accounts ?? []) {
    try {
      const next = await provider.refreshToken(decryptToken(account.access_token_enc));
      const { error: updateError } = await supabaseAdmin
        .from("instagram_accounts")
        .update({
          access_token_enc: encryptToken(next.accessToken),
          token_expires_at: next.expiresAt.toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", account.id);
      if (!updateError) refreshed += 1;
      else console.error("[cron/refresh-tokens] update failed", account.id, updateError);
    } catch (err) {
      console.error("[cron/refresh-tokens] refresh failed", account.id, err);
    }
  }
  return Response.json({ refreshed });
}

// Lovable's scheduled jobs do not document their HTTP method, so accept both.
export const Route = createFileRoute("/api/public/cron/refresh-tokens")({
  server: { handlers: { GET: handle, POST: handle } },
});
