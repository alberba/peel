import type {
  CandidatePullRequest,
  CommitAssociation,
  CommitRef,
  ConfidenceLevel,
  PullRequestRef,
} from "../types";

interface SelectionResult {
  association: CommitAssociation;
  selectedPr?: PullRequestRef;
  candidatePrs: PullRequestRef[];
}

function scoreCandidate(commit: CommitRef, analyzedPr: PullRequestRef, candidate: PullRequestRef): CandidatePullRequest {
  let score = 0;
  const scoreSignals: string[] = [];

  if (candidate.state === "closed" && candidate.mergedAt) {
    score += 50;
    scoreSignals.push("merged PR");
  }

  if (candidate.baseRef === analyzedPr.headRef) {
    score += 35;
    scoreSignals.push(`base=${analyzedPr.headRef}`);
  }

  if (candidate.baseRef !== analyzedPr.baseRef) {
    score += 8;
    scoreSignals.push("different base branch from release PR");
  }

  if (candidate.mergedAt && analyzedPr.mergedAt && candidate.mergedAt <= analyzedPr.mergedAt) {
    score += 25;
    scoreSignals.push("merged before release PR");
  }

  if (candidate.mergedAt && commit.committedAt && candidate.mergedAt >= commit.committedAt) {
    score += 6;
    scoreSignals.push("merge time consistent with commit");
  }

  if (candidate.isDraft) {
    score -= 10;
    scoreSignals.push("draft candidate");
  }

  return {
    ...candidate,
    score,
    scoreSignals,
  };
}

function buildConfidence(score: number, gap: number): ConfidenceLevel {
  if (score >= 90 && gap >= 20) {
    return "high";
  }

  if (score >= 60 && gap >= 10) {
    return "medium";
  }

  return "low";
}

export function selectOriginalPullRequest(
  commit: CommitRef,
  analyzedPr: PullRequestRef,
  candidates: PullRequestRef[],
): SelectionResult {
  const filtered = candidates.filter((candidate) => candidate.number !== analyzedPr.number);

  if (filtered.length === 0) {
    return {
      association: {
        sha: commit.sha,
        status: "orphan",
        candidatePrNumbers: [],
        reason: "GitHub did not expose any original PR for this commit in the target repository.",
        confidence: "low",
      },
      candidatePrs: [],
    };
  }

  const scored = filtered
    .map((candidate) => scoreCandidate(commit, analyzedPr, candidate))
    .sort((left, right) => right.score - left.score || right.number - left.number);

  const best = scored[0];
  const second = scored[1];
  const scoreGap = second ? best.score - second.score : best.score;
  const confidence = buildConfidence(best.score, scoreGap);

  if (second && scoreGap < 10) {
    return {
      association: {
        sha: commit.sha,
        status: "ambiguous",
        candidatePrNumbers: scored.slice(0, 3).map((candidate) => candidate.number),
        reason: "Several PRs look equally plausible for this commit.",
        confidence: "low",
      },
      candidatePrs: scored.slice(0, 3),
    };
  }

  const reasons = best.scoreSignals.length > 0 ? best.scoreSignals.join(", ") : "fallback match";

  return {
    association: {
      sha: commit.sha,
      status: "matched",
      selectedPrNumber: best.number,
      candidatePrNumbers: scored.map((candidate) => candidate.number),
      reason: `Selected PR #${best.number} because ${reasons}.`,
      confidence,
    },
    selectedPr: best,
    candidatePrs: scored,
  };
}
