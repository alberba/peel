import type { CommitRef, PullRequestRef, RepoPullTarget } from "../types";

const GITHUB_API_VERSION = "2022-11-28";
const USER_AGENT = "peel";

interface RawGitHubUser {
  login: string;
  avatar_url: string;
}

interface RawGitHubRepository {
  private: boolean;
}

interface RawGitHubBranchRef {
  ref: string;
  sha: string;
  repo: RawGitHubRepository | null;
}

interface RawGitHubPullRequest {
  id: number;
  number: number;
  title: string;
  html_url: string;
  state: string;
  merged_at: string | null;
  merge_commit_sha: string | null;
  draft: boolean;
  commits: number;
  user: RawGitHubUser | null;
  base: RawGitHubBranchRef;
  head: RawGitHubBranchRef;
}

interface RawCommitListEntry {
  sha: string;
  html_url: string;
  author: RawGitHubUser | null;
  commit: {
    message: string;
    author: {
      name: string | null;
      date: string | null;
    } | null;
  };
}

interface RawCompareResponse {
  commits: RawCommitListEntry[];
}

export class GitHubApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly payload?: unknown,
  ) {
    super(message);
    this.name = "GitHubApiError";
  }
}

function buildHeaders(accessToken?: string): HeadersInit {
  return {
    Accept: "application/vnd.github+json",
    "User-Agent": USER_AGENT,
    "X-GitHub-Api-Version": GITHUB_API_VERSION,
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };
}

async function githubFetch<T>(path: string, accessToken?: string): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: buildHeaders(accessToken),
  });

  if (!response.ok) {
    let payload: unknown;

    try {
      payload = await response.json();
    } catch {
      payload = await response.text();
    }

    const message =
      typeof payload === "object" && payload && "message" in payload
        ? String((payload as { message?: string }).message)
        : `GitHub request failed with status ${response.status}`;

    throw new GitHubApiError(message, response.status, payload);
  }

  return (await response.json()) as T;
}

function mapPullRequest(raw: RawGitHubPullRequest, owner: string, repo: string): PullRequestRef {
  return {
    id: raw.id,
    number: raw.number,
    owner,
    repo,
    title: raw.title,
    authorLogin: raw.user?.login ?? null,
    url: raw.html_url,
    baseRef: raw.base.ref,
    baseSha: raw.base.sha,
    headRef: raw.head.ref,
    headSha: raw.head.sha,
    state: raw.state,
    mergedAt: raw.merged_at,
    mergeCommitSha: raw.merge_commit_sha,
    isDraft: raw.draft,
    commitCount: raw.commits,
    isPrivateRepo: Boolean(raw.base.repo?.private),
  };
}

function mapCommit(raw: RawCommitListEntry): CommitRef {
  const headline = raw.commit.message.split("\n")[0]?.trim() || "(no commit title)";

  return {
    sha: raw.sha,
    shortSha: raw.sha.slice(0, 7),
    messageHeadline: headline,
    authorName: raw.commit.author?.name ?? null,
    authorLogin: raw.author?.login ?? null,
    committedAt: raw.commit.author?.date ?? null,
    url: raw.html_url,
  };
}

export async function getViewer(accessToken: string): Promise<{ login: string; avatarUrl: string | null }> {
  const viewer = await githubFetch<RawGitHubUser>("/user", accessToken);
  return {
    login: viewer.login,
    avatarUrl: viewer.avatar_url ?? null,
  };
}

export async function getPullRequest(target: RepoPullTarget, accessToken?: string): Promise<PullRequestRef> {
  const raw = await githubFetch<RawGitHubPullRequest>(
    `/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/pulls/${target.pullNumber}`,
    accessToken,
  );

  return mapPullRequest(raw, target.owner, target.repo);
}

async function listPullRequestCommits(target: RepoPullTarget, accessToken?: string): Promise<CommitRef[]> {
  const commits: CommitRef[] = [];

  for (let page = 1; page <= 3; page += 1) {
    const raw = await githubFetch<RawCommitListEntry[]>(
      `/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/pulls/${target.pullNumber}/commits?per_page=100&page=${page}`,
      accessToken,
    );

    commits.push(...raw.map(mapCommit));

    if (raw.length < 100) {
      break;
    }
  }

  return commits;
}

async function compareCommits(pr: PullRequestRef, accessToken?: string): Promise<CommitRef[]> {
  const commits: CommitRef[] = [];

  for (let page = 1; page <= 50; page += 1) {
    const raw = await githubFetch<RawCompareResponse>(
      `/repos/${encodeURIComponent(pr.owner)}/${encodeURIComponent(pr.repo)}/compare/${pr.baseSha}...${pr.headSha}?per_page=100&page=${page}`,
      accessToken,
    );

    commits.push(...raw.commits.map(mapCommit));

    if (raw.commits.length < 100) {
      break;
    }
  }

  return commits;
}

export async function getIncludedCommits(pr: PullRequestRef, accessToken?: string): Promise<{ commits: CommitRef[]; compareFallbackUsed: boolean }> {
  if (pr.commitCount > 250) {
    return {
      commits: await compareCommits(pr, accessToken),
      compareFallbackUsed: true,
    };
  }

  return {
    commits: await listPullRequestCommits(
      {
        owner: pr.owner,
        repo: pr.repo,
        pullNumber: pr.number,
      },
      accessToken,
    ),
    compareFallbackUsed: false,
  };
}

export async function getAssociatedPullRequests(
  owner: string,
  repo: string,
  commitSha: string,
  accessToken?: string,
): Promise<PullRequestRef[]> {
  const raw = await githubFetch<RawGitHubPullRequest[]>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${commitSha}/pulls?per_page=100&page=1`,
    accessToken,
  );

  return raw.map((item) => mapPullRequest(item, owner, repo));
}
