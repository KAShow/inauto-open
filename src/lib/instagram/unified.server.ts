// Instagram API with Unified login (Graph v23.0, graph.facebook.com).
// New Meta apps no longer offer Instagram Login; they get a Facebook Login for
// Business configuration instead. The owner logs in with Instagram or
// Facebook, shares their Instagram account with the app, and the app receives
// a business system-user token that does not expire by default. No Facebook
// Page is needed. Used when INSTAGRAM_CONFIG_ID is set; INSTAGRAM_APP_ID and
// INSTAGRAM_APP_SECRET are then the Meta app's own ID and secret.
import type {
  InstagramProvider,
  InstagramRefreshedToken,
  InstagramTokenResult,
} from "./provider.server";
import { appId, appSecret, GRAPH_VERSION, graph, graphCalls, redirectUri } from "./real.server";

const FB_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

function configId(): string {
  const id = process.env["INSTAGRAM_CONFIG_ID"];
  if (!id) throw new Error("Missing INSTAGRAM_CONFIG_ID env var.");
  return id;
}

// Meta reports expires_at = 0 for tokens that never expire.
async function tokenExpiry(token: string): Promise<Date | null> {
  const params = new URLSearchParams({
    input_token: token,
    access_token: `${appId()}|${appSecret()}`,
  });
  try {
    const debug = await graph<{ data?: { expires_at?: number } }>(
      `${FB_BASE}/debug_token?${params.toString()}`,
    );
    const seconds = debug.data?.expires_at ?? 0;
    return seconds > 0 ? new Date(seconds * 1000) : null;
  } catch (err) {
    console.warn("[instagram] could not read token expiry, assuming it never expires", err);
    return null;
  }
}

export const unifiedInstagramProvider: InstagramProvider = {
  getAuthorizeUrl(state: string, options?: { forceReauth?: boolean }): string {
    const params = new URLSearchParams({
      client_id: appId(),
      config_id: configId(),
      redirect_uri: redirectUri(),
      response_type: "code",
      // A configuration can default to returning a token; we need a code.
      override_default_response_type: "true",
      state,
    });
    if (options?.forceReauth) params.set("auth_type", "reauthenticate");
    return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${params.toString()}`;
  },

  async exchangeCode(code: string): Promise<InstagramTokenResult> {
    const tokenParams = new URLSearchParams({
      client_id: appId(),
      client_secret: appSecret(),
      redirect_uri: redirectUri(),
      code,
    });
    const { access_token: token } = await graph<{ access_token: string }>(
      `${FB_BASE}/oauth/access_token?${tokenParams.toString()}`,
    );
    const auth = { headers: { Authorization: `Bearer ${token}` } };

    // The token belongs to the business, not to an Instagram account: ask which
    // accounts were shared during login. The first one is linked; connect again
    // to add another.
    const assigned = await graph<{ data?: { id: string; username?: string }[] }>(
      `${FB_BASE}/me/assigned_instagram_accounts?fields=id,username`,
      auth,
    );
    const account = assigned.data?.[0];
    if (!account) throw new Error("No Instagram account was shared with the app during login.");

    const subscribe = new URLSearchParams({ subscribed_fields: "comments,messages" });
    await graph<{ success: boolean }>(
      `${FB_BASE}/${account.id}/subscribed_apps?${subscribe.toString()}`,
      { method: "POST", ...auth },
    );

    return {
      igUserId: account.id,
      username: account.username ?? account.id,
      accessToken: token,
      expiresAt: await tokenExpiry(token),
    };
  },

  // Only reached if the configuration was set to expiring tokens: those are
  // renewed by logging in again, not through an API call.
  async refreshToken(_token: string): Promise<InstagramRefreshedToken> {
    throw new Error("Unified login tokens are renewed by connecting the account again.");
  },

  ...graphCalls(FB_BASE),
};
