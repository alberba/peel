import { z } from "zod";

import type { RepoPullTarget } from "./types";

const pullPathSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1),
  pullNumber: z.number().int().positive(),
});

function sanitize(input: string): string {
  return input.trim().replace(/\/+$/, "");
}

export function parsePullRequestInput(input: string): RepoPullTarget {
  const normalized = sanitize(input);

  if (!normalized) {
    throw new Error("Paste a GitHub pull request URL or path.");
  }

  if (normalized.startsWith("/")) {
    return parsePullRequestPath(normalized);
  }

  if (!/^https?:\/\//i.test(normalized)) {
    return parsePullRequestPath(normalized.startsWith("/") ? normalized : `/${normalized}`);
  }

  let url: URL;

  try {
    url = new URL(normalized);
  } catch {
    throw new Error("Invalid URL format.");
  }

  if (url.hostname !== "github.com") {
    throw new Error("Only github.com pull request URLs are supported in this MVP.");
  }

  return parsePullRequestPath(url.pathname);
}

export function parsePullRequestPath(pathname: string): RepoPullTarget {
  const match = pathname.match(/^\/(?<owner>[^/]+)\/(?<repo>[^/]+)\/pull\/(?<pullNumber>\d+)$/i);

  if (!match?.groups) {
    throw new Error("Expected a path like /owner/repo/pull/123.");
  }

  return pullPathSchema.parse({
    owner: match.groups.owner,
    repo: match.groups.repo,
    pullNumber: Number(match.groups.pullNumber),
  });
}

export function toCanonicalPullPath(target: RepoPullTarget): string {
  return `/${target.owner}/${target.repo}/pull/${target.pullNumber}`;
}
