import type { AstroCookies } from "astro";
import { randomUUID } from "node:crypto";

import type { ViewerSession } from "../types";
import { TtlStore } from "./ttl-store";

const SESSION_COOKIE = "peel_session";
const OAUTH_STATE_COOKIE = "peel_oauth_state";
const SESSION_TTL_MS = 1000 * 60 * 60 * 8;
const OAUTH_STATE_TTL_MS = 1000 * 60 * 10;

const sessionStore = new TtlStore<ViewerSession>(SESSION_TTL_MS);
const oauthStateStore = new TtlStore<{ nextPath: string }>(OAUTH_STATE_TTL_MS);

function baseCookieOptions() {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "lax" as const,
    secure: import.meta.env.PROD,
  };
}

export function getViewerSession(cookies: AstroCookies): ViewerSession | null {
  const sessionId = cookies.get(SESSION_COOKIE)?.value;

  if (!sessionId) {
    return null;
  }

  return sessionStore.get(sessionId);
}

export function createViewerSession(cookies: AstroCookies, session: Omit<ViewerSession, "id" | "createdAt">): ViewerSession {
  const stored: ViewerSession = {
    id: randomUUID(),
    createdAt: Date.now(),
    ...session,
  };

  sessionStore.set(stored.id, stored);
  cookies.set(SESSION_COOKIE, stored.id, {
    ...baseCookieOptions(),
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });

  return stored;
}

export function clearViewerSession(cookies: AstroCookies): void {
  const sessionId = cookies.get(SESSION_COOKIE)?.value;

  if (sessionId) {
    sessionStore.delete(sessionId);
  }

  cookies.delete(SESSION_COOKIE, baseCookieOptions());
}

export function createOauthState(cookies: AstroCookies, nextPath: string): string {
  const state = randomUUID();
  oauthStateStore.set(state, { nextPath });
  cookies.set(OAUTH_STATE_COOKIE, state, {
    ...baseCookieOptions(),
    maxAge: Math.floor(OAUTH_STATE_TTL_MS / 1000),
  });
  return state;
}

export function consumeOauthState(cookies: AstroCookies, state: string): { nextPath: string } | null {
  const expectedState = cookies.get(OAUTH_STATE_COOKIE)?.value;

  cookies.delete(OAUTH_STATE_COOKIE, baseCookieOptions());

  if (!expectedState || expectedState !== state) {
    return null;
  }

  return oauthStateStore.take(state);
}
