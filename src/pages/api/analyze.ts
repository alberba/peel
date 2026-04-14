import type { APIRoute } from "astro";

import { parsePullRequestInput, toCanonicalPullPath } from "../../lib/github-url";
import { redirectResponse } from "../../lib/server/http";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const formData = await request.formData();
  const input = String(formData.get("pullUrl") || "");

  try {
    const target = parsePullRequestInput(input);
    return redirectResponse(toCanonicalPullPath(target));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not parse the submitted pull request URL.";
    return redirectResponse(`/?error=${encodeURIComponent(message)}&next=${encodeURIComponent(input)}`);
  }
};
