import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isInstagramMock } from "../provider.server";
import { mockInstagramProvider } from "../mock.server";
import { MetaApiError, realInstagramProvider } from "../real.server";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("real Instagram provider", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  // Drives the retry backoff timers while the request is in flight.
  async function settle<T>(promise: Promise<T>): Promise<T> {
    promise.catch(() => undefined);
    await vi.runAllTimersAsync();
    return promise;
  }

  it("retries transient failures and then succeeds", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("network down"))
      .mockResolvedValueOnce(json({ error: { message: "Service unavailable" } }, 503))
      .mockResolvedValueOnce(json({ message_id: "m1" }));

    await settle(realInstagramProvider.sendDm("token", "ig1", "user1", { text: "hi" }));
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("gives up after the retries and surfaces the Meta error", async () => {
    fetchMock.mockImplementation(async () => json({ error: { message: "Busy", code: 2 } }, 500));

    await expect(
      settle(realInstagramProvider.sendDm("token", "ig1", "user1", { text: "hi" })),
    ).rejects.toMatchObject({ message: "Busy", status: 500, code: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not retry a rejected request and keeps Meta's error code", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ error: { message: "Error validating access token", code: 190 } }, 400),
    );

    const error = await settle(
      realInstagramProvider.sendDm("token", "ig1", "user1", { text: "hi" }),
    ).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(MetaApiError);
    expect(error).toMatchObject({ code: 190, status: 400 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps media thumbnails for the posts picker", async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        data: [
          {
            id: "1",
            caption: "Reel",
            thumbnail_url: "https://cdn/t.jpg",
            permalink: "https://ig/1",
          },
          { id: "2", media_url: "https://cdn/m.jpg", permalink: "https://ig/2" },
          { id: "3", permalink: "https://ig/3" },
        ],
      }),
    );

    await expect(settle(realInstagramProvider.listMedia("token", "ig1"))).resolves.toEqual([
      { id: "1", caption: "Reel", thumbnailUrl: "https://cdn/t.jpg", permalink: "https://ig/1" },
      { id: "2", thumbnailUrl: "https://cdn/m.jpg", permalink: "https://ig/2" },
      { id: "3", permalink: "https://ig/3" },
    ]);
  });
});

describe("isInstagramMock", () => {
  afterEach(() => vi.unstubAllEnvs());

  it('is off unless INSTAGRAM_MOCK is exactly "true"', () => {
    vi.stubEnv("INSTAGRAM_MOCK", "");
    expect(isInstagramMock()).toBe(false);
    vi.stubEnv("INSTAGRAM_MOCK", "false");
    expect(isInstagramMock()).toBe(false);
    vi.stubEnv("INSTAGRAM_MOCK", "true");
    expect(isInstagramMock()).toBe(true);
  });
});

describe("adding another account", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("asks Instagram to re-authenticate only when adding", () => {
    vi.stubEnv("INSTAGRAM_APP_ID", "123");
    vi.stubEnv("APP_URL", "https://app.example.com");
    const plain = new URL(realInstagramProvider.getAuthorizeUrl("s"));
    const add = new URL(realInstagramProvider.getAuthorizeUrl("s", { forceReauth: true }));
    expect(plain.searchParams.has("force_reauth")).toBe(false);
    expect(add.searchParams.get("force_reauth")).toBe("true");
  });

  it("mock provider returns a distinct account when adding", async () => {
    const first = await mockInstagramProvider.exchangeCode("mock");
    const code = new URL(
      mockInstagramProvider.getAuthorizeUrl("s", { forceReauth: true }),
    ).searchParams.get("code");
    const second = await mockInstagramProvider.exchangeCode(code ?? "");
    expect(second.igUserId).not.toBe(first.igUserId);
    expect(second.username).not.toBe(first.username);
  });
});
