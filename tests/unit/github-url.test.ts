import { describe, expect, it } from "vitest";

import { parsePullRequestInput, toCanonicalPullPath } from "../../src/lib/github-url";

describe("parsePullRequestInput", () => {
  it("parses a full GitHub URL", () => {
    expect(parsePullRequestInput("https://github.com/openai/codex/pull/123")).toEqual({
      owner: "openai",
      repo: "codex",
      pullNumber: 123,
    });
  });

  it("parses a short canonical path", () => {
    expect(parsePullRequestInput("/owner/repo/pull/42")).toEqual({
      owner: "owner",
      repo: "repo",
      pullNumber: 42,
    });
  });

  it("rejects non-github hosts", () => {
    expect(() => parsePullRequestInput("https://gitlab.com/owner/repo/-/merge_requests/1")).toThrow(
      "Only github.com pull request URLs are supported in this MVP.",
    );
  });

  it("builds a canonical path", () => {
    expect(
      toCanonicalPullPath({
        owner: "owner",
        repo: "repo",
        pullNumber: 77,
      }),
    ).toBe("/owner/repo/pull/77");
  });
});
