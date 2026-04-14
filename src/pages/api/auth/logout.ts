import type { APIRoute } from "astro";

import { redirectResponse } from "../../../lib/server/http";
import { clearViewerSession } from "../../../lib/server/session";

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  clearViewerSession(cookies);
  return redirectResponse("/?info=Your GitHub session has been cleared.");
};
