import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { unifiedInstagramProvider } from "../unified.server";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Unified login provider", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("INSTAGRAM_APP_ID", "app1");
    vi.stubEnv("INSTAGRAM_APP_SECRET", "secret1");
    vi.stubEnv("INSTAGRAM_CONFIG_ID", "cfg1");
    vi.stubEnv("APP_URL", "https://my-app.example.com");
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("logs in through Facebook Login for Business with the configuration", () => {
    const url = new URL(unifiedInstagramProvider.getAuthorizeUrl("st"));
    expect(url.origin).toBe("https://www.facebook.com");
    expect(url.searchParams.get("config_id")).toBe("cfg1");
    expect(url.searchParams.get("client_id")).toBe("app1");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://my-app.example.com/api/instagram/callback",
    );
    expect(url.searchParams.get("state")).toBe("st");
  });

  it("exchanges the code, links the shared account and subscribes it", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ access_token: "bisu" }))
      .mockResolvedValueOnce(json({ data: [{ id: "ig9", username: "shop" }] }))
      .mockResolvedValueOnce(json({ success: true }))
      .mockResolvedValueOnce(json({ data: { expires_at: 0 } }));

    const result = await unifiedInstagramProvider.exchangeCode("code1");

    expect(result).toEqual({
      igUserId: "ig9",
      username: "shop",
      accessToken: "bisu",
      expiresAt: null,
    });
    const urls = fetchMock.mock.calls.map(([u]) => String(u));
    expect(urls[0]).toContain("https://graph.facebook.com/v23.0/oauth/access_token?");
    expect(urls[1]).toContain("/me/assigned_instagram_accounts");
    expect(urls[2]).toContain("/ig9/subscribed_apps?subscribed_fields=comments%2Cmessages");
    expect(fetchMock.mock.calls[2]?.[1]).toMatchObject({ method: "POST" });
  });

  it("refuses a login that shared no Instagram account", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ access_token: "bisu" }))
      .mockResolvedValueOnce(json({ data: [] }));

    await expect(unifiedInstagramProvider.exchangeCode("code1")).rejects.toThrow(
      "No Instagram account",
    );
  });

  it("sends messages through graph.facebook.com", async () => {
    fetchMock.mockResolvedValueOnce(json({ message_id: "m1" }));

    await expect(
      unifiedInstagramProvider.sendPrivateReplyToComment("bisu", "ig9", "c1", { text: "hi" }),
    ).resolves.toEqual({ messageId: "m1" });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://graph.facebook.com/v23.0/ig9/messages",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      recipient: { comment_id: "c1" },
      message: { text: "hi" },
    });
  });
});
