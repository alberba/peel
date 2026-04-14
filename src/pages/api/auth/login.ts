import type { APIRoute } from "astro";

import { buildGitHubAuthorizeUrl } from "../../../lib/server/github-oauth";
import { redirectResponse } from "../../../lib/server/http";
import { createOauthState } from "../../../lib/server/session";
import { isOAuthConfigured } from "../../../lib/server/env";

export const prerender = false;

export const GET: APIRoute = async ({ url, cookies }) => {
  if (!isOAuthConfigured()) {
    return redirectResponse("/?error=GitHub OAuth is not configured for this deployment.");
  }

  const requestedNext = url.searchParams.get("next");
  const nextPath = requestedNext?.startsWith("/") ? requestedNext : "/";
  const state = createOauthState(cookies, nextPath);
  return redirectResponse(buildGitHubAuthorizeUrl(url, state));
};
