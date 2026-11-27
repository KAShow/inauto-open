import { createFileRoute } from "@tanstack/react-router";

import type { NormalizedInstagramEvent } from "@/lib/automation/engine.server";

const SIM_TYPES = ["comment", "dm", "story_reply", "story_mention", "postback"] as const;
type SimType = (typeof SIM_TYPES)[number];

// Mock-only dev simulator: builds a normalized event with the same shape the
// webhook route produces (comment, dm, story reply/mention, quick-reply
// postback) and runs it through the automation engine.
// Returns 404 unless INSTAGRAM_MOCK is enabled.
export const Route = createFileRoute("/api/dev/simulate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { isInstagramMock } = await import("@/lib/instagram/provider.server");
        if (!isInstagramMock()) return new Response("Not found", { status: 404 });

        const authHeader = request.headers.get("authorization");
        const token = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : null;
        if (!token) return new Response("Unauthorized", { status: 401 });

        let body: unknown;
        try {
          body = (await request.json()) as unknown;
        } catch {
          return new Response("Bad payload", { status: 400 });
        }
        const input = body as {
          type?: unknown;
          text?: unknown;
          mediaId?: unknown;
          fromUsername?: unknown;
          fromId?: unknown;
          eventId?: unknown;
          payload?: unknown;
        };
        const type = SIM_TYPES.includes(input.type as SimType)
          ? (input.type as SimType)
          : "comment";
        const text = typeof input.text === "string" ? input.text : "";
        const mediaId = typeof input.mediaId === "string" ? input.mediaId : undefined;
        const payload = typeof input.payload === "string" ? input.payload : undefined;
        const fromUsername =
          typeof input.fromUsername === "string" && input.fromUsername.trim() !== ""
            ? input.fromUsername.trim()
            : "mock_user";
        const localId =
          typeof input.eventId === "string" && input.eventId.trim() !== ""
            ? input.eventId.trim()
            : `mock-${Date.now()}`;
        // Stable sender id per username so repeated simulations hit the same
        // contact (needed for AI conversation history and broadcasts).
        const fromId =
          typeof input.fromId === "string" && input.fromId.trim() !== ""
            ? input.fromId.trim()
            : `mock-user-${fromUsername}`;

        const { randomUUID } = await import("node:crypto");
        const [{ supabaseAdmin }] = await Promise.all([
          import("@/integrations/supabase/client.server"),
        ]);
        const {
          data: { user },
          error: userError,
        } = await supabaseAdmin.auth.getUser(token);
        if (userError || !user) return new Response("Unauthorized", { status: 401 });

        const { data: account, error: accountError } = await supabaseAdmin
          .from("instagram_accounts")
          .select("ig_user_id")
          .eq("user_id", user.id)
          .eq("status", "active")
          .order("connected_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (accountError) return new Response(accountError.message, { status: 500 });
        if (!account) return new Response("No connected account", { status: 400 });

        const { processInstagramEvent } = await import("@/lib/automation/engine.server");
        try {
          const base = {
            accountIgUserId: account.ig_user_id,
            text,
            fromId,
            fromUsername,
          };
          const event: NormalizedInstagramEvent =
            type === "comment"
              ? {
                  ...base,
                  eventKey: `comment:${localId}-${randomUUID()}`,
                  trigger: "comment",
                  commentId: `mock-comment-${localId}`,
                  ...(mediaId ? { mediaId } : {}),
                }
              : type === "postback"
                ? {
                    ...base,
                    eventKey: `postback:${localId}-${randomUUID()}`,
                    trigger: "postback",
                    messageId: `mock-mid-${localId}`,
                    ...(payload ? { payload } : {}),
                  }
                : {
                    ...base,
                    eventKey: `message:${localId}-${randomUUID()}`,
                    trigger:
                      type === "story_reply"
                        ? "story_reply"
                        : type === "story_mention"
                          ? "story_mention"
                          : "message",
                    messageId: `mock-mid-${localId}`,
                    ...(type !== "dm" ? { storyId: `mock-story-${localId}` } : {}),
                  };
          const result = await processInstagramEvent(event);
          return Response.json(result);
        } catch (err) {
          console.error("[dev/simulate]", err);
          return new Response("Processing error", { status: 500 });
        }
      },
    },
  },
});
