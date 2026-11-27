// Server-only helpers for Meta's signed deauthorize / data-deletion callbacks.

// Reads the form-encoded `signed_request`, verifies it with the Instagram app
// secret and returns the Instagram user id it names (null when invalid).
export async function readSignedUserId(request: Request): Promise<string | null> {
  const secret = process.env["INSTAGRAM_APP_SECRET"];
  if (!secret) return null;
  let signedRequest: string | null = null;
  try {
    const form = await request.formData();
    const value = form.get("signed_request");
    signedRequest = typeof value === "string" ? value : null;
  } catch {
    return null;
  }
  if (!signedRequest) return null;

  const { parseSignedRequest } = await import("@/lib/crypto.server");
  const payload = parseSignedRequest(signedRequest, secret);
  const userId = payload?.["user_id"];
  if (typeof userId === "string" && userId !== "") return userId;
  if (typeof userId === "number") return String(userId);
  return null;
}
