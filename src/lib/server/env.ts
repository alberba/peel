export function getAppUrl(requestUrl?: URL): string {
  const configured = import.meta.env.APP_URL?.trim();

  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  if (requestUrl) {
    return requestUrl.origin;
  }

  return "http://localhost:4321";
}

export function isOAuthConfigured(): boolean {
  return Boolean(import.meta.env.GITHUB_CLIENT_ID && import.meta.env.GITHUB_CLIENT_SECRET);
}

export function requireOAuthConfig() {
  if (!isOAuthConfigured()) {
    throw new Error("GitHub OAuth is not configured. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.");
  }

  return {
    clientId: import.meta.env.GITHUB_CLIENT_ID as string,
    clientSecret: import.meta.env.GITHUB_CLIENT_SECRET as string,
  };
}
