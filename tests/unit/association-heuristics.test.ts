import { describe, expect, it } from "vitest";

import { selectOriginalPullRequest } from "../../src/lib/server/association-heuristics";
import type { CommitRef, PullRequestRef } from "../../src/lib/types";

function buildPr(overrides: Partial<PullRequestRef>): PullRequestRef {
  return {
    id: overrides.number ?? 1,
    number: overrides.number ?? 1,
    owner: "acme",
    repo: "widgets",
    title: `PR ${overrides.number ?? 1}`,
    authorLogin: "octocat",
    url: `https://github.com/acme/widgets/pull/${overrides.number ?? 1}`,
    baseRef: "main",
    baseSha: "base-sha",
    headRef: "stage",
    headSha: "head-sha",
    state: "closed",
    mergedAt: "2026-04-12T10:00:00Z",
    mergeCommitSha: null,
    isDraft: false,
    commitCount: 1,
    isPrivateRepo: false,
    ...overrides,
  };
}

const commit: CommitRef = {
  sha: "abcdef1234567890",
  shortSha: "abcdef1",
  messageHeadline: "Ship feature",
  authorName: "Dev",
  authorLogin: "dev",
  committedAt: "2026-04-10T09:00:00Z",
  url: "https://github.com/acme/widgets/commit/abcdef1234567890",
};

describe("selectOriginalPullRequest", () => {
  it("prefers PRs merged into the release source branch", () => {
    const analyzedPr = buildPr({
      number: 100,
      baseRef: "main",
      headRef: "stage",
      mergedAt: "2026-04-14T10:00:00Z",
    });

    const selection = selectOriginalPullRequest(commit, analyzedPr, [
      buildPr({ number: 11, baseRef: "stage", mergedAt: "2026-04-13T09:00:00Z" }),
      buildPr({ number: 12, baseRef: "main", mergedAt: "2026-04-13T09:00:00Z" }),
    ]);

    expect(selection.association.status).toBe("matched");
    expect(selection.association.selectedPrNumber).toBe(11);
  });

  it("marks orphan when only the analyzed PR is returned", () => {
    const analyzedPr = buildPr({ number: 100 });
    const selection = selectOriginalPullRequest(commit, analyzedPr, [analyzedPr]);

    expect(selection.association.status).toBe("orphan");
    expect(selection.candidatePrs).toEqual([]);
  });

  it("marks ambiguous when candidates have nearly identical scores", () => {
    const analyzedPr = buildPr({
      number: 100,
      baseRef: "main",
      headRef: "stage",
      mergedAt: "2026-04-14T10:00:00Z",
    });

    const selection = selectOriginalPullRequest(commit, analyzedPr, [
      buildPr({ number: 21, baseRef: "stage", mergedAt: "2026-04-13T09:00:00Z" }),
      buildPr({ number: 22, baseRef: "stage", mergedAt: "2026-04-13T08:00:00Z" }),
    ]);

    expect(selection.association.status).toBe("ambiguous");
    expect(selection.candidatePrs.map((candidate) => candidate.number).sort((left, right) => left - right)).toEqual([21, 22]);
  });
});
