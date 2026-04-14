import { getAppUrl, requireOAuthConfig } from "./env";

interface GitHubTokenResponse {
  access_token?: string;
  token_type?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

export function buildGitHubAuthorizeUrl(requestUrl: URL, state: string): string {
  const { clientId } = requireOAuthConfig();
  const callbackUrl = `${getAppUrl(requestUrl)}/api/auth/callback`;
  const url = new URL("https://github.com/login/oauth/authorize");

  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", callbackUrl);
  url.searchParams.set("scope", "repo read:user");
  url.searchParams.set("state", state);

  return url.toString();
}

export async function exchangeCodeForAccessToken(code: string, requestUrl: URL): Promise<string> {
  const { clientId, clientSecret } = requireOAuthConfig();
  const callbackUrl = `${getAppUrl(requestUrl)}/api/auth/callback`;

  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: callbackUrl,
    }),
  });

  if (!response.ok) {
    throw new Error(`GitHub token exchange failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as GitHubTokenResponse;

  if (!payload.access_token) {
    throw new Error(payload.error_description || payload.error || "GitHub did not return an access token.");
  }

  return payload.access_token;
}
