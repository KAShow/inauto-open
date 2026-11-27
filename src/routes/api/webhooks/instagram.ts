import { createFileRoute } from "@tanstack/react-router";

import { normalizePayload } from "@/lib/automation/normalize";

// Meta verification (GET) + event receiver (POST) for Instagram webhooks.
// Subscribe to the `comments` and `messages` fields in the Meta App Dashboard.
export const Route = createFileRoute("/api/webhooks/instagram")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const mode = url.searchParams.get("hub.mode");
        const token = url.searchParams.get("hub.verify_token");
        const challenge = url.searchParams.get("hub.challenge") ?? "";
        const expected = process.env["INSTAGRAM_VERIFY_TOKEN"];
        // Compared in constant time, and never a match against an unset token.
        if (mode === "subscribe" && expected && (await matchesVerifyToken(token, expected))) {
          // Echoed back verbatim, so pin the type instead of letting a sniffing
          // client treat the challenge as markup.
          return new Response(challenge, {
            status: 200,
            headers: { "content-type": "text/plain; charset=utf-8" },
          });
        }
        return new Response("Forbidden", { status: 403 });
      },

      POST: async ({ request }) => {
        const { isInstagramMock } = await import("@/lib/instagram/provider.server");

        // Bound the body before reading it: this runs before any signature
        // check, so an unauthenticated caller must not be able to make the
        // worker buffer an arbitrarily large payload.
        const declaredLength = Number(request.headers.get("content-length") ?? "0");
        if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
          return new Response("Payload too large", { status: 413 });
        }
        const rawBody = await request.text();
        if (rawBody.length > MAX_BODY_BYTES) {
          return new Response("Payload too large", { status: 413 });
        }

        // Signatures are verified whenever an app secret is configured, so a
        // stray INSTAGRAM_MOCK flag can never turn this public endpoint into an
        // unauthenticated one that injects events into real accounts.
        if (!isInstagramMock() || process.env["INSTAGRAM_APP_SECRET"]) {
          const ok = await verifySignature(request, rawBody);
          if (!ok) return new Response("Invalid signature", { status: 401 });
        }

        let payload: unknown;
        try {
          payload = JSON.parse(rawBody) as unknown;
        } catch {
          return new Response("Bad payload", { status: 400 });
        }

        // Processed before answering, not in waitUntil: on Lovable (Cloudflare)
        // database calls made after the response stalled for ~30 s until the
        // background task was cancelled, so comments were stored but never
        // answered. A normal event takes a second or two, well within Meta's
        // wait; if Meta does retry, webhook_events dedups the delivery.
        const { processInstagramEvent } = await import("@/lib/automation/engine.server");
        for (const event of normalizePayload(payload)) {
          const started = Date.now();
          try {
            await processInstagramEvent(event);
          } catch (err) {
            console.error("[webhook/instagram] event failed", event.eventKey, err);
          }
          const elapsed = Date.now() - started;
          if (elapsed > SLOW_EVENT_MS) {
            console.warn("[webhook/instagram] slow event", event.eventKey, `${elapsed} ms`);
          }
        }
        return Response.json({ ok: true });
      },
    },
  },
});

// Meta's webhook payloads are small; anything larger is not a real delivery.
const MAX_BODY_BYTES = 1_000_000;

// Logged so a slow database or Meta call shows up in the server logs.
const SLOW_EVENT_MS = 5_000;

async function matchesVerifyToken(token: string | null, expected: string): Promise<boolean> {
  if (!token) return false;
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(token), digest(expected));
}

async function verifySignature(request: Request, rawBody: string): Promise<boolean> {
  const secret = process.env["INSTAGRAM_APP_SECRET"];
  const header = request.headers.get("X-Hub-Signature-256");
  if (!secret || !header || !header.startsWith("sha256=")) return false;
  const { createHmac, timingSafeEqual } = await import("node:crypto");
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody, "utf8").digest("hex"));
  const actual = Buffer.from(header.slice("sha256=".length));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
