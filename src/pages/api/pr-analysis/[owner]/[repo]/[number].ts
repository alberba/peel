import type { APIRoute } from "astro";

import { z } from "zod";

import { analyzePullRequest } from "../../../../../lib/server/pr-analysis";
import { getViewerSession } from "../../../../../lib/server/session";
import { GitHubApiError } from "../../../../../lib/server/github-api";
import { jsonResponse } from "../../../../../lib/server/http";

const paramsSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1),
  number: z.coerce.number().int().positive(),
});

export const prerender = false;

export const GET: APIRoute = async ({ params, cookies }) => {
  try {
    const parsed = paramsSchema.parse(params);
    const analysis = await analyzePullRequest(
      {
        owner: parsed.owner,
        repo: parsed.repo,
        pullNumber: parsed.number,
      },
      getViewerSession(cookies) ?? undefined,
    );

    return jsonResponse(analysis);
  } catch (caught) {
    if (caught instanceof GitHubApiError) {
      return jsonResponse(
        {
          error: caught.message,
          status: caught.status,
        },
        caught.status,
      );
    }

    if (caught instanceof z.ZodError) {
      return jsonResponse(
        {
          error: "Invalid route parameters.",
          details: z.flattenError(caught),
        },
        400,
      );
    }

    return jsonResponse(
      {
        error: caught instanceof Error ? caught.message : "Unexpected error while generating the analysis.",
      },
      500,
    );
  }
};
