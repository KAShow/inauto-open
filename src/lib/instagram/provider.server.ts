// Server-only Instagram provider abstraction.
// The real provider is used unless INSTAGRAM_MOCK === "true". Set that in
// .env.local for local work without Meta credentials; never in production.
export interface InstagramMedia {
  id: string;
  caption?: string;
  thumbnailUrl?: string;
  permalink: string;
}

export interface InstagramTokenResult {
  igUserId: string;
  username: string;
  accessToken: string;
  // null = the token does not expire (Unified login's default).
  expiresAt: Date | null;
}

export interface InstagramRefreshedToken {
  accessToken: string;
  expiresAt: Date;
}

// Link buttons attached to a DM (Instagram button template: max 3, title <= 20 chars).
export interface InstagramButton {
  title: string;
  url: string;
}

// Quick replies: tappable chips under a DM (max 13, title <= 20 chars). The
// payload comes back in the `quick_reply.payload` webhook field when tapped.
export interface InstagramQuickReply {
  title: string;
  payload: string;
}

export interface InstagramMessage {
  text: string;
  buttons?: InstagramButton[];
  quick_replies?: InstagramQuickReply[];
}

// Result of a sent DM. Instagram echoes every message the account sends back
// through the webhook with the same message id, which is how automated sends
// are told apart from the owner's own replies.
export interface InstagramSendResult {
  messageId?: string;
}

export interface InstagramProfile {
  username?: string;
  name?: string;
}

export interface InstagramProvider {
  // forceReauth makes Instagram ask which account to log in with (adding a second account).
  getAuthorizeUrl(state: string, options?: { forceReauth?: boolean }): string;
  exchangeCode(code: string): Promise<InstagramTokenResult>;
  refreshToken(token: string): Promise<InstagramRefreshedToken>;
  listMedia(token: string, igUserId: string): Promise<InstagramMedia[]>;
  sendPrivateReplyToComment(
    token: string,
    igUserId: string,
    commentId: string,
    message: InstagramMessage,
  ): Promise<InstagramSendResult>;
  replyToComment(token: string, commentId: string, text: string): Promise<void>;
  sendDm(
    token: string,
    igUserId: string,
    recipientIgsid: string,
    message: InstagramMessage,
  ): Promise<InstagramSendResult>;
  getProfile(token: string, igsid: string): Promise<InstagramProfile>;
}

// Opt in explicitly. A missing or misspelled env var must not silently put a
// deployment into mock mode: mock mode disables webhook signature checks and
// opens /api/dev/simulate, so the safe default is the real provider (which
// fails loudly if Meta credentials are absent).
export function isInstagramMock(): boolean {
  return process.env["INSTAGRAM_MOCK"] === "true";
}

// New Meta apps only offer Unified login (a Facebook Login for Business
// configuration). Setting its configuration id switches to it.
export function isUnifiedLogin(): boolean {
  return Boolean(process.env["INSTAGRAM_CONFIG_ID"]);
}

// Async + dynamic imports on purpose: callers (routes, *.functions.ts) ship to
// the client bundle, so server-only modules must be loaded inside handlers.
export async function getInstagramProvider(): Promise<InstagramProvider> {
  if (!isInstagramMock()) {
    if (isUnifiedLogin()) {
      const { unifiedInstagramProvider } = await import("./unified.server");
      return unifiedInstagramProvider;
    }
    const { realInstagramProvider } = await import("./real.server");
    return realInstagramProvider;
  }
  const { mockInstagramProvider } = await import("./mock.server");
  return mockInstagramProvider;
}
