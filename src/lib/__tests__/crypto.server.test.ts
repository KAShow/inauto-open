import { createHmac, randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

import {
  decryptToken,
  encryptToken,
  parseSignedRequest,
  signState,
  verifyState,
} from "../crypto.server";

beforeAll(() => {
  process.env["TOKEN_ENCRYPTION_KEY"] = randomBytes(32).toString("base64");
});

describe("token encryption", () => {
  it("round-trips and never stores plaintext", () => {
    const enc = encryptToken("IGQVJ-secret-token");
    expect(enc).not.toContain("secret");
    expect(decryptToken(enc)).toBe("IGQVJ-secret-token");
  });

  it("produces a different ciphertext each time (random IV)", () => {
    expect(encryptToken("x")).not.toBe(encryptToken("x"));
  });

  it("rejects tampered ciphertext", () => {
    const enc = encryptToken("token");
    const tampered = enc.slice(0, -2) + (enc.endsWith("A") ? "BB" : "AA");
    expect(() => decryptToken(tampered)).toThrow();
  });
});

describe("OAuth state", () => {
  const userId = "66a354af-a1b7-4eed-a137-629d432e9f6f";

  it("verifies a signed state and returns the user id", () => {
    expect(verifyState(signState(userId))).toBe(userId);
  });

  it("rejects a forged or malformed state", () => {
    const state = signState("user-a");
    expect(verifyState(state.replace("user-a", "user-b"))).toBeNull();
    expect(verifyState("garbage")).toBeNull();
    expect(verifyState("")).toBeNull();
  });

  it("rejects a tampered signature", () => {
    const state = signState(userId);
    expect(verifyState(state.slice(0, -2) + (state.endsWith("a") ? "bb" : "aa"))).toBeNull();
  });

  it("never produces the same state twice", () => {
    expect(signState(userId)).not.toBe(signState(userId));
  });

  it("rejects the legacy unbounded `<userId>.<sig>` format", () => {
    expect(verifyState(`${userId}.deadbeef`)).toBeNull();
  });

  it("expires and rejects clock-skewed states", () => {
    const realNow = Date.now;
    const signedAt = (offsetMs: number) => {
      Date.now = () => realNow() + offsetMs;
      try {
        return signState(userId);
      } finally {
        Date.now = realNow;
      }
    };

    expect(verifyState(signedAt(-9 * 60 * 1000))).toBe(userId);
    expect(verifyState(signedAt(-11 * 60 * 1000))).toBeNull();
    expect(verifyState(signedAt(10 * 60 * 1000))).toBeNull();
  });
});

describe("parseSignedRequest", () => {
  const secret = "app-secret";
  function sign(payload: object, key = secret): string {
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = createHmac("sha256", key).update(body).digest().toString("base64url");
    return `${sig}.${body}`;
  }

  it("returns the payload for a valid signature", () => {
    expect(parseSignedRequest(sign({ user_id: "123", algorithm: "HMAC-SHA256" }), secret)).toEqual({
      user_id: "123",
      algorithm: "HMAC-SHA256",
    });
  });

  it("rejects a wrong secret or tampered payload", () => {
    expect(parseSignedRequest(sign({ user_id: "1" }, "other"), secret)).toBeNull();
    const [sig] = sign({ user_id: "1" }).split(".");
    const forged = Buffer.from(JSON.stringify({ user_id: "2" })).toString("base64url");
    expect(parseSignedRequest(`${sig}.${forged}`, secret)).toBeNull();
    expect(parseSignedRequest("garbage", secret)).toBeNull();
  });
});
