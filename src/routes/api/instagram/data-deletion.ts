import { createFileRoute } from "@tanstack/react-router";

// Meta "Data deletion request" callback: deletes the linked Instagram account
// and everything tied to it (contacts, campaigns, logs, broadcasts cascade),
// then returns the status URL + confirmation code Meta shows to the person.
export const Route = createFileRoute("/api/instagram/data-deletion")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { readSignedUserId } = await import("@/lib/instagram/meta-callbacks.server");
        const igUserId = await readSignedUserId(request);
        if (!igUserId) return new Response("Invalid signed_request", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin
          .from("instagram_accounts")
          .delete()
          .eq("ig_user_id", igUserId);
        if (error) return new Response(error.message, { status: 500 });

        const { randomUUID } = await import("node:crypto");
        const code = randomUUID();
        const base = process.env["APP_URL"] ?? "http://localhost:8080";
        return Response.json({
          url: `${base}/data-deletion?code=${code}`,
          confirmation_code: code,
        });
      },
    },
  },
});
