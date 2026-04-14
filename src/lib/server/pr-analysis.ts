import type {
  AnalysisWarning,
  CommitRef,
  GroupedPrAnalysis,
  PullRequestGroup,
  PullRequestRef,
  RepoPullTarget,
  ViewerSession,
} from "../types";
import { getAssociatedPullRequests, getIncludedCommits, getPullRequest } from "./github-api";
import { selectOriginalPullRequest } from "./association-heuristics";
import { TtlStore } from "./ttl-store";

const ANALYSIS_TTL_MS = 1000 * 60 * 10;
const ASSOCIATION_TTL_MS = 1000 * 60 * 10;
const analysisStore = new TtlStore<GroupedPrAnalysis>(ANALYSIS_TTL_MS);
const associationStore = new TtlStore<PullRequestRef[]>(ASSOCIATION_TTL_MS);

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function next(): Promise<void> {
    const index = cursor;
    cursor += 1;

    if (index >= items.length) {
      return;
    }

    results[index] = await worker(items[index], index);
    await next();
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => next()));
  return results;
}

function buildViewerScope(session?: ViewerSession): string {
  return session?.login ? `viewer:${session.login}` : "viewer:anonymous";
}

function buildWarnings(
  analyzedPr: PullRequestRef,
  compareFallbackUsed: boolean,
  groups: PullRequestGroup[],
  orphanCount: number,
  ambiguousCount: number,
): AnalysisWarning[] {
  const warnings: AnalysisWarning[] = [];

  if (!analyzedPr.mergedAt) {
    warnings.push({
      code: "open_pr",
      level: "info",
      title: "Open PR",
      detail: "This pull request is still open, so the commit set may continue changing.",
    });
  }

  if (compareFallbackUsed) {
    warnings.push({
      code: "large_pr_compare_fallback",
      level: "info",
      title: "Large PR fallback",
      detail: "The PR exceeds 250 commits, so the app used GitHub compare pagination instead of the standard pull-request commit listing.",
    });
  }

  if (ambiguousCount > 0) {
    warnings.push({
      code: "ambiguous_matches",
      level: "warning",
      title: "Ambiguous associations",
      detail: `${ambiguousCount} commit${ambiguousCount === 1 ? "" : "s"} could plausibly belong to multiple PRs.`,
    });
  }

  if (orphanCount > 0) {
    warnings.push({
      code: "orphan_commits",
      level: "warning",
      title: "Unmatched commits",
      detail:
        `${orphanCount} commit${orphanCount === 1 ? "" : "s"} had no detectable original PR. ` +
        "Squash merges, rebases, cherry-picks, and manual promotions commonly cause this.",
    });
  }

  if (groups.some((group) => group.confidence !== "high")) {
    warnings.push({
      code: "heuristic_result",
      level: "info",
      title: "Best-effort grouping",
      detail: "Commit-to-PR matching relies on GitHub association data plus branch/date heuristics. Treat low-confidence groups as hints, not proof.",
    });
  }

  return warnings;
}

export async function analyzePullRequest(target: RepoPullTarget, session?: ViewerSession): Promise<GroupedPrAnalysis> {
  const scope = buildViewerScope(session);
  const cacheKey = `analysis:${scope}:${target.owner}:${target.repo}:${target.pullNumber}`;
  const cached = analysisStore.get(cacheKey);

  if (cached) {
    return cached;
  }

  const accessToken = session?.accessToken;
  const analyzedPr = await getPullRequest(target, accessToken);
  const { commits, compareFallbackUsed } = await getIncludedCommits(analyzedPr, accessToken);
  const grouped = new Map<number, PullRequestGroup>();
  const orphanCommits: GroupedPrAnalysis["orphanCommits"] = [];
  const ambiguousCommits: GroupedPrAnalysis["ambiguousCommits"] = [];

  await mapWithConcurrency(commits, 6, async (commit) => {
    const associationCacheKey = `assoc:${scope}:${target.owner}:${target.repo}:${commit.sha}`;
    const cachedAssociations = associationStore.get(associationCacheKey);
    const candidatePrs =
      cachedAssociations ??
      (await getAssociatedPullRequests(target.owner, target.repo, commit.sha, accessToken));

    if (!cachedAssociations) {
      associationStore.set(associationCacheKey, candidatePrs);
    }

    const selection = selectOriginalPullRequest(commit, analyzedPr, candidatePrs);

    if (selection.association.status === "orphan") {
      orphanCommits.push({
        ...commit,
        reason: selection.association.reason,
      });
      return;
    }

    if (selection.association.status === "ambiguous") {
      ambiguousCommits.push({
        ...commit,
        reason: selection.association.reason,
        candidatePrs: selection.candidatePrs,
      });
      return;
    }

    const selectedPr = selection.selectedPr as PullRequestRef;
    const existingGroup = grouped.get(selectedPr.number);

    if (existingGroup) {
      existingGroup.commits.push(commit);

      if (existingGroup.confidence === "medium" && selection.association.confidence === "high") {
        existingGroup.confidence = "high";
      }

      if (existingGroup.confidence === "low" && selection.association.confidence !== "low") {
        existingGroup.confidence = selection.association.confidence;
      }

      return;
    }

    grouped.set(selectedPr.number, {
      pr: selectedPr,
      commits: [commit],
      confidence: selection.association.confidence,
      reason: selection.association.reason,
    });
  });

  const includedPrs = Array.from(grouped.values()).sort((left, right) => right.commits.length - left.commits.length);
  const warnings = buildWarnings(analyzedPr, compareFallbackUsed, includedPrs, orphanCommits.length, ambiguousCommits.length);

  const analysis: GroupedPrAnalysis = {
    analyzedPr,
    includedPrs,
    orphanCommits: orphanCommits.sort(compareCommitDates),
    ambiguousCommits: ambiguousCommits.sort(compareCommitDates),
    warnings,
    stats: {
      totalCommits: commits.length,
      includedPrCount: includedPrs.length,
      orphanCount: orphanCommits.length,
      ambiguousCount: ambiguousCommits.length,
    },
    generatedAt: new Date().toISOString(),
    viewer: {
      login: session?.login ?? null,
      authenticated: Boolean(session),
    },
  };

  analysisStore.set(cacheKey, analysis);
  return analysis;
}

function compareCommitDates(left: CommitRef, right: CommitRef): number {
  const leftValue = left.committedAt ? new Date(left.committedAt).getTime() : 0;
  const rightValue = right.committedAt ? new Date(right.committedAt).getTime() : 0;
  return rightValue - leftValue;
}
