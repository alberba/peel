import type { APIRoute } from "astro";

import { exchangeCodeForAccessToken } from "../../../lib/server/github-oauth";
import { redirectResponse } from "../../../lib/server/http";
import { createViewerSession, consumeOauthState } from "../../../lib/server/session";
import { getViewer } from "../../../lib/server/github-api";

export const prerender = false;

export const GET: APIRoute = async ({ url, cookies }) => {
  const error = url.searchParams.get("error");

  if (error) {
    return redirectResponse(`/?error=${encodeURIComponent(`GitHub OAuth failed: ${error}`)}`);
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (!code || !state) {
    return redirectResponse("/?error=GitHub OAuth callback was missing code or state.");
  }

  const statePayload = consumeOauthState(cookies, state);

  if (!statePayload) {
    return redirectResponse("/?error=OAuth state validation failed. Please try again.");
  }

  try {
    const accessToken = await exchangeCodeForAccessToken(code, url);
    const viewer = await getViewer(accessToken);

    createViewerSession(cookies, {
      accessToken,
      login: viewer.login,
      avatarUrl: viewer.avatarUrl,
    });

    return redirectResponse(statePayload.nextPath || "/");
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "GitHub OAuth callback failed.";
    return redirectResponse(`/?error=${encodeURIComponent(message)}`);
  }
};
