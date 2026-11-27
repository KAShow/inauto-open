// Server-only token encryption + OAuth state signing (AES-256-GCM, HMAC-SHA256).
// Never import this module from client code: it reads server env secrets.
// Route files and *.functions.ts ship to the client bundle, so import it
// dynamically inside server handlers instead:
//   const { encryptToken } = await import("@/lib/crypto.server");
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

function getKey(): Buffer {
  const raw = process.env["TOKEN_ENCRYPTION_KEY"];
  if (!raw) {
    throw new Error("Missing TOKEN_ENCRYPTION_KEY env var.");
  }
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded.");
  }
  return key;
}

export function encryptToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export function decryptToken(enc: string): string {
  const parts = enc.split(":");
  const ivB64 = parts[0];
  const tagB64 = parts[1];
  const dataB64 = parts[2];
  if (!ivB64 || !tagB64 || !dataB64 || parts.length !== 3) {
    throw new Error("Malformed encrypted token.");
  }
  const decipher = createDecipheriv("aes-256-gcm", getKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(dataB64, "base64")), decipher.final()]);
  return plain.toString("utf8");
}

// OAuth `state` carries the user id, HMAC-signed so the callback can trust it
// without a user session. A signed user id alone would be a permanent bearer
// value — leaked once (browser history, referrer, Meta-side logs) it would let
// anyone attach an Instagram account to that user forever. So every state also
// carries a random nonce and an issue time, and expires with STATE_TTL_MS.
const STATE_TTL_MS = 10 * 60 * 1000;
// Tolerate small clock skew between the signing and verifying instance.
const STATE_SKEW_MS = 60 * 1000;
const STATE_VERSION = "v2";

// Separate key for state signing, so the same bytes never serve as both the
// AES-GCM token key and an HMAC key.
function stateKey(): Buffer {
  return createHmac("sha256", getKey()).update("instagram-oauth-state-v2", "utf8").digest();
}

function stateSignature(payload: string): string {
  return createHmac("sha256", stateKey()).update(payload, "utf8").digest("hex");
}

export function signState(userId: string): string {
  const payload = `${STATE_VERSION}.${userId}.${Date.now().toString(36)}.${randomBytes(16).toString("hex")}`;
  return `${payload}.${stateSignature(payload)}`;
}

export function verifyState(state: string): string | null {
  const parts = state.split(".");
  if (parts.length !== 5) return null;
  const [version, userId, issuedAtB36, nonce, sig] = parts as [
    string,
    string,
    string,
    string,
    string,
  ];
  if (version !== STATE_VERSION || !userId || !issuedAtB36 || !nonce) return null;

  const expected = stateSignature(`${version}.${userId}.${issuedAtB36}.${nonce}`);
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  const issuedAt = Number.parseInt(issuedAtB36, 36);
  if (!Number.isFinite(issuedAt)) return null;
  const age = Date.now() - issuedAt;
  if (age > STATE_TTL_MS || age < -STATE_SKEW_MS) return null;

  return userId;
}

// Meta `signed_request` (deauthorize / data-deletion callbacks):
// base64url(HMAC-SHA256(payload, app secret)) + "." + base64url(JSON payload).
export function parseSignedRequest(
  signedRequest: string,
  appSecret: string,
): Record<string, unknown> | null {
  const [sigPart, payloadPart, extra] = signedRequest.split(".");
  if (!sigPart || !payloadPart || extra !== undefined) return null;
  const expected = createHmac("sha256", appSecret).update(payloadPart, "utf8").digest();
  const actual = Buffer.from(sigPart, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as unknown;
    return typeof payload === "object" && payload !== null
      ? (payload as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
