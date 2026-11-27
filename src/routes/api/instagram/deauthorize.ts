import { createFileRoute } from "@tanstack/react-router";

// Meta "Deauthorize callback": the person removed InAuto from their Instagram
// apps. Marks the linked account disconnected so automations stop.
// Configure in Meta App Dashboard → Instagram → Business login settings.
export const Route = createFileRoute("/api/instagram/deauthorize")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { readSignedUserId } = await import("@/lib/instagram/meta-callbacks.server");
        const igUserId = await readSignedUserId(request);
        if (!igUserId) return new Response("Invalid signed_request", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin
          .from("instagram_accounts")
          .update({ status: "disconnected", updated_at: new Date().toISOString() })
          .eq("ig_user_id", igUserId);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
