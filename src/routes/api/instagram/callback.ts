import { createFileRoute } from "@tanstack/react-router";

// OAuth callback: verifies `state`, exchanges the code, stores/updates the
// linked account with the encrypted token, then redirects back to settings.
// Works for both mock and real providers.
export const Route = createFileRoute("/api/instagram/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const base = process.env["APP_URL"] ?? "http://localhost:8080";
        const done = (params: string) =>
          Response.redirect(`${base}/dashboard/settings/instagram?${params}`, 302);

        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (!code || !state) return done("error=missing_params");

        try {
          const [{ verifyState, encryptToken }, { getInstagramProvider }, server] =
            await Promise.all([
              import("@/lib/crypto.server"),
              import("@/lib/instagram/provider.server"),
              import("@/integrations/supabase/client.server"),
            ]);

          const userId = verifyState(state);
          if (!userId) return done("error=invalid_state");

          const provider = await getInstagramProvider();
          const result = await provider.exchangeCode(code);

          // An Instagram account belongs to exactly one app user. Refuse to
          // re-link it from another user while the owner is still connected,
          // instead of silently reassigning it (which would hand over that
          // user's campaigns and logs). A disconnected account may move.
          const { data: existing, error: lookupError } = await server.supabaseAdmin
            .from("instagram_accounts")
            .select("user_id, status")
            .eq("ig_user_id", result.igUserId)
            .maybeSingle();
          if (lookupError) throw new Error(lookupError.message);
          if (existing && existing.user_id !== userId && existing.status !== "disconnected") {
            return done("error=account_taken");
          }

          const { error } = await server.supabaseAdmin.from("instagram_accounts").upsert(
            {
              user_id: userId,
              ig_user_id: result.igUserId,
              username: result.username,
              access_token_enc: encryptToken(result.accessToken),
              token_expires_at: result.expiresAt?.toISOString() ?? null,
              status: "active",
              updated_at: new Date().toISOString(),
            },
            { onConflict: "ig_user_id" },
          );
          if (error) throw new Error(error.message);

          return done("connected=1");
        } catch (err) {
          console.error("[instagram/callback]", err);
          return done("error=exchange_failed");
        }
      },
    },
  },
});
