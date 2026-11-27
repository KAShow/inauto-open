// Mock Instagram provider: behaves like the real API without Meta credentials.
// Send functions only log instead of calling the network.
import type {
  InstagramMedia,
  InstagramProvider,
  InstagramRefreshedToken,
  InstagramTokenResult,
  InstagramMessage,
  InstagramProfile,
  InstagramSendResult,
} from "./provider.server";

const MOCK_IG_USER_ID = "17841400000000001";
const MOCK_USERNAME = "mock_creator";

// Fake Instagram message id, so mock sends exercise the same echo matching.
function mockMessageId(): string {
  return `mock-mid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function appUrl(): string {
  return process.env["APP_URL"] ?? "http://localhost:8080";
}

function describe(message: InstagramMessage): string {
  const buttons = (message.buttons ?? []).map((b) => `[${b.title} -> ${b.url}]`).join(" ");
  const quick = (message.quick_replies ?? []).map((q) => `{${q.title} => ${q.payload}}`).join(" ");
  return [message.text, buttons, quick].filter((part) => part !== "").join(" ");
}

export const mockInstagramProvider: InstagramProvider = {
  getAuthorizeUrl(state: string, options?: { forceReauth?: boolean }): string {
    // Adding another account yields a distinct fake one ("mock:<n>").
    const code = options?.forceReauth ? `mock:${Date.now().toString(36)}` : "mock";
    const params = new URLSearchParams({ code, state });
    return `${appUrl()}/api/instagram/callback?${params.toString()}`;
  },

  async exchangeCode(code: string): Promise<InstagramTokenResult> {
    const extra = code.startsWith("mock:") ? code.slice(5).replace(/[^a-z0-9]/gi, "") : "";
    return {
      igUserId: extra ? `${MOCK_IG_USER_ID}${extra}` : MOCK_IG_USER_ID,
      username: extra ? `${MOCK_USERNAME}_${extra}` : MOCK_USERNAME,
      accessToken: "mock-access-token",
      expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
    };
  },

  async refreshToken(_token: string): Promise<InstagramRefreshedToken> {
    return {
      accessToken: "mock-access-token",
      expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
    };
  },

  async listMedia(_token: string, _igUserId: string): Promise<InstagramMedia[]> {
    return [
      {
        id: "mock-media-1",
        caption: "New collection just dropped",
        permalink: "https://www.instagram.com/p/mock1/",
      },
      {
        id: "mock-media-2",
        caption: "Behind the scenes",
        permalink: "https://www.instagram.com/p/mock2/",
      },
      {
        id: "mock-media-3",
        caption: "Ask me about prices",
        permalink: "https://www.instagram.com/p/mock3/",
      },
    ];
  },

  async sendPrivateReplyToComment(
    _token: string,
    _igUserId: string,
    commentId: string,
    message: InstagramMessage,
  ): Promise<InstagramSendResult> {
    console.info(`[IG-MOCK] private reply to comment ${commentId}: ${describe(message)}`);
    return { messageId: mockMessageId() };
  },

  async replyToComment(_token: string, commentId: string, text: string): Promise<void> {
    console.info(`[IG-MOCK] public reply to comment ${commentId}: ${text}`);
  },

  async sendDm(
    _token: string,
    _igUserId: string,
    recipientIgsid: string,
    message: InstagramMessage,
  ): Promise<InstagramSendResult> {
    console.info(`[IG-MOCK] DM to ${recipientIgsid}: ${describe(message)}`);
    return { messageId: mockMessageId() };
  },

  async getProfile(_token: string, igsid: string): Promise<InstagramProfile> {
    return { username: `mock_${igsid.slice(-4)}` };
  },
};
