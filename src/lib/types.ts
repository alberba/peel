export type ConfidenceLevel = "high" | "medium" | "low";
export type AssociationStatus = "matched" | "orphan" | "ambiguous";

export interface RepoPullTarget {
  owner: string;
  repo: string;
  pullNumber: number;
}

export interface PullRequestRef {
  id: number;
  number: number;
  owner: string;
  repo: string;
  title: string;
  authorLogin: string | null;
  url: string;
  baseRef: string;
  baseSha: string;
  headRef: string;
  headSha: string;
  state: string;
  mergedAt: string | null;
  mergeCommitSha: string | null;
  isDraft: boolean;
  commitCount: number;
  isPrivateRepo: boolean;
}

export interface CommitRef {
  sha: string;
  shortSha: string;
  messageHeadline: string;
  authorName: string | null;
  authorLogin: string | null;
  committedAt: string | null;
  url: string;
}

export interface CandidatePullRequest extends PullRequestRef {
  score: number;
  scoreSignals: string[];
}

export interface CommitAssociation {
  sha: string;
  status: AssociationStatus;
  selectedPrNumber?: number;
  candidatePrNumbers: number[];
  reason: string;
  confidence: ConfidenceLevel;
}

export interface PullRequestGroup {
  pr: PullRequestRef;
  commits: CommitRef[];
  confidence: ConfidenceLevel;
  reason: string;
}

export interface EnrichedOrphanCommit extends CommitRef {
  reason: string;
}

export interface EnrichedAmbiguousCommit extends CommitRef {
  reason: string;
  candidatePrs: PullRequestRef[];
}

export interface AnalysisWarning {
  code:
    | "oauth_not_configured"
    | "private_repo_requires_auth"
    | "open_pr"
    | "large_pr_compare_fallback"
    | "ambiguous_matches"
    | "orphan_commits"
    | "heuristic_result";
  level: "info" | "warning";
  title: string;
  detail: string;
}

export interface GroupedPrAnalysis {
  analyzedPr: PullRequestRef;
  includedPrs: PullRequestGroup[];
  orphanCommits: EnrichedOrphanCommit[];
  ambiguousCommits: EnrichedAmbiguousCommit[];
  warnings: AnalysisWarning[];
  stats: {
    totalCommits: number;
    includedPrCount: number;
    orphanCount: number;
    ambiguousCount: number;
  };
  generatedAt: string;
  viewer: {
    login: string | null;
    authenticated: boolean;
  };
}

export interface ViewerSession {
  id: string;
  accessToken: string;
  login: string | null;
  avatarUrl: string | null;
  createdAt: number;
}
