// Real Instagram provider: Instagram API with Instagram Login (Graph v23.0),
// for Meta apps that still offer it. New Meta apps only offer Unified login,
// see unified.server.ts; both share the Graph calls exported here.
import type {
  InstagramMedia,
  InstagramProvider,
  InstagramRefreshedToken,
  InstagramTokenResult,
  InstagramMessage,
  InstagramProfile,
  InstagramSendResult,
} from "./provider.server";

export const GRAPH_VERSION = "v23.0";
const IG_BASE = `https://graph.instagram.com/${GRAPH_VERSION}`;
const LONG_LIVED_DAYS = 60;

export function appId(): string {
  const id = process.env["INSTAGRAM_APP_ID"];
  if (!id) throw new Error("Missing INSTAGRAM_APP_ID env var.");
  return id;
}

export function appSecret(): string {
  const secret = process.env["INSTAGRAM_APP_SECRET"];
  if (!secret) throw new Error("Missing INSTAGRAM_APP_SECRET env var.");
  return secret;
}

export function redirectUri(): string {
  const base = process.env["APP_URL"] ?? "http://localhost:8080";
  return `${base}/api/instagram/callback`;
}

// Carries Meta's numeric error code (190 = invalid / expired access token) so
// callers can classify failures without matching on the message text.
export class MetaApiError extends Error {
  readonly status: number;
  readonly code: number | undefined;

  constructor(message: string, status: number, code?: number) {
    super(message);
    this.name = "MetaApiError";
    this.status = status;
    this.code = code;
  }
}

async function metaError(response: Response): Promise<MetaApiError> {
  const fallback = `Meta request failed with status ${response.status}.`;
  try {
    const body = (await response.json()) as { error?: { message?: string; code?: unknown } };
    const code = typeof body.error?.code === "number" ? body.error.code : undefined;
    return new MetaApiError(body.error?.message ?? fallback, response.status, code);
  } catch {
    return new MetaApiError(fallback, response.status);
  }
}

// Network errors, 5xx and 429 are retried: the webhook is answered 200 before
// sending, so Meta never redelivers and a transient failure would lose the lead.
const RETRY_DELAYS_MS = [300, 900];

function isTransient(err: unknown): boolean {
  if (err instanceof MetaApiError) return err.status >= 500 || err.status === 429;
  return true;
}

export async function graph<T>(url: string, init?: RequestInit): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, init);
      if (!response.ok) throw await metaError(response);
      return (await response.json()) as T;
    } catch (err) {
      const delay = RETRY_DELAYS_MS[attempt];
      if (delay === undefined || !isTransient(err)) throw err;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

type Recipient = { id: string } | { comment_id: string };

function quickReplies(message: InstagramMessage): Record<string, unknown> {
  const items = (message.quick_replies ?? []).slice(0, 13);
  if (items.length === 0) return {};
  return {
    quick_replies: items.map((q) => ({
      content_type: "text",
      title: q.title.slice(0, 20),
      payload: q.payload,
    })),
  };
}

function messagePayload(message: InstagramMessage): unknown {
  const buttons = (message.buttons ?? []).slice(0, 3);
  // Quick replies only attach to text messages, so a step with both gets the
  // links appended to the text instead of a button template.
  if (message.quick_replies?.length) {
    return { text: textWithLinks(message), ...quickReplies(message) };
  }
  if (buttons.length === 0) return { text: message.text };
  return {
    attachment: {
      type: "template",
      payload: {
        template_type: "button",
        text: message.text,
        buttons: buttons.map((b) => ({ type: "web_url", url: b.url, title: b.title.slice(0, 20) })),
      },
    },
  };
}

function textWithLinks(message: InstagramMessage): string {
  const links = (message.buttons ?? []).map((b) => `${b.title}: ${b.url}`);
  return [message.text, ...links].join("\n");
}

// Sends a text, quick-reply or button-template message. If Meta rejects the
// rich payload for this recipient type, falls back to plain text with the
// links appended.
async function sendMessage(
  base: string,
  token: string,
  igUserId: string,
  recipient: Recipient,
  message: InstagramMessage,
): Promise<InstagramSendResult> {
  const url = `${base}/${igUserId}/messages`;
  const init = (body: unknown): RequestInit => ({
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ recipient, message: body }),
  });
  type Sent = { message_id?: string };
  const result = (sent: Sent): InstagramSendResult =>
    sent.message_id ? { messageId: sent.message_id } : {};
  try {
    return result(await graph<Sent>(url, init(messagePayload(message))));
  } catch (err) {
    if (!message.buttons?.length && !message.quick_replies?.length) throw err;
    console.warn("[instagram] rich message rejected, sending plain text:", err);
    return result(await graph<Sent>(url, init({ text: textWithLinks(message) })));
  }
}

// The calls that work the same with either login style; only the host differs
// (graph.instagram.com for Instagram Login, graph.facebook.com for Unified).
export function graphCalls(
  base: string,
): Pick<
  InstagramProvider,
  "listMedia" | "sendPrivateReplyToComment" | "replyToComment" | "sendDm" | "getProfile"
> {
  return {
    async listMedia(token: string, igUserId: string): Promise<InstagramMedia[]> {
      const params = new URLSearchParams({
        fields: "id,caption,thumbnail_url,media_url,permalink",
        limit: "50",
      });
      type MetaMedia = {
        id: string;
        caption?: string;
        thumbnail_url?: string;
        media_url?: string;
        permalink: string;
      };
      const result = await graph<{ data?: MetaMedia[] }>(
        `${base}/${igUserId}/media?${params.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      // Videos only have a still in thumbnail_url; images only have media_url.
      return (result.data ?? []).map((item): InstagramMedia => {
        const thumbnailUrl = item.thumbnail_url ?? item.media_url;
        return {
          id: item.id,
          permalink: item.permalink,
          ...(item.caption ? { caption: item.caption } : {}),
          ...(thumbnailUrl ? { thumbnailUrl } : {}),
        };
      });
    },

    async sendPrivateReplyToComment(
      token: string,
      igUserId: string,
      commentId: string,
      message: InstagramMessage,
    ): Promise<InstagramSendResult> {
      return sendMessage(base, token, igUserId, { comment_id: commentId }, message);
    },

    async replyToComment(token: string, commentId: string, text: string): Promise<void> {
      const params = new URLSearchParams({ message: text });
      await graph<unknown>(`${base}/${commentId}/replies?${params.toString()}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    },

    async sendDm(
      token: string,
      igUserId: string,
      recipientIgsid: string,
      message: InstagramMessage,
    ): Promise<InstagramSendResult> {
      return sendMessage(base, token, igUserId, { id: recipientIgsid }, message);
    },

    async getProfile(token: string, igsid: string): Promise<InstagramProfile> {
      const params = new URLSearchParams({ fields: "username,name" });
      return graph<InstagramProfile>(`${base}/${igsid}?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    },
  };
}

export const realInstagramProvider: InstagramProvider = {
  getAuthorizeUrl(state: string, options?: { forceReauth?: boolean }): string {
    const params = new URLSearchParams({
      client_id: appId(),
      redirect_uri: redirectUri(),
      scope:
        "instagram_business_basic,instagram_business_manage_messages,instagram_business_manage_comments",
      response_type: "code",
      state,
    });
    if (options?.forceReauth) params.set("force_reauth", "true");
    return `https://www.instagram.com/oauth/authorize?${params.toString()}`;
  },

  async exchangeCode(code: string): Promise<InstagramTokenResult> {
    // 1) Short-lived token.
    const shortForm = new URLSearchParams({
      client_id: appId(),
      client_secret: appSecret(),
      grant_type: "authorization_code",
      redirect_uri: redirectUri(),
      code,
    });
    const short = await graph<{ access_token: string }>(
      "https://api.instagram.com/oauth/access_token",
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: shortForm.toString(),
      },
    );

    // 2) Long-lived token (60 days).
    const longParams = new URLSearchParams({
      grant_type: "ig_exchange_token",
      client_secret: appSecret(),
      access_token: short.access_token,
    });
    const long = await graph<{ access_token: string }>(
      `https://graph.instagram.com/access_token?${longParams.toString()}`,
    );

    // 3) Profile.
    const profile = await graph<{ user_id: string; username: string }>(
      `https://graph.instagram.com/${GRAPH_VERSION}/me?fields=user_id,username`,
      { headers: { Authorization: `Bearer ${long.access_token}` } },
    );

    // 4) Account-level webhook subscription. Instagram Login apps only receive
    // comments/messages webhooks for accounts that subscribed the app.
    const subscribeParams = new URLSearchParams({ subscribed_fields: "comments,messages" });
    await graph<{ success: boolean }>(
      `https://graph.instagram.com/${GRAPH_VERSION}/${profile.user_id}/subscribed_apps?${subscribeParams.toString()}`,
      { method: "POST", headers: { Authorization: `Bearer ${long.access_token}` } },
    );

    return {
      igUserId: profile.user_id,
      username: profile.username,
      accessToken: long.access_token,
      expiresAt: new Date(Date.now() + LONG_LIVED_DAYS * 24 * 60 * 60 * 1000),
    };
  },

  async refreshToken(token: string): Promise<InstagramRefreshedToken> {
    const params = new URLSearchParams({
      grant_type: "ig_refresh_token",
      access_token: token,
    });
    const refreshed = await graph<{ access_token: string }>(
      `https://graph.instagram.com/refresh_access_token?${params.toString()}`,
    );
    return {
      accessToken: refreshed.access_token,
      expiresAt: new Date(Date.now() + LONG_LIVED_DAYS * 24 * 60 * 60 * 1000),
    };
  },

  ...graphCalls(IG_BASE),
};
