export interface GitBranchInfo {
	readonly name: string;
	// Set when the branch is only on a remote so far, such as origin.
	readonly remote?: string;
}

export interface GitWorktree {
	readonly folder: string;
	readonly branch?: string;
	readonly current: boolean;
}

export interface GitRepository {
	readonly name: string;
	// Missing when no branch is checked out.
	readonly branch?: string;
	// Missing in a repository without commits.
	readonly commit?: { readonly id: string; readonly title: string; readonly at: number };
	readonly upstream?: string;
	readonly ahead: number;
	readonly behind: number;
	// How many files are changed, and the first of them.
	readonly changed: number;
	readonly files: readonly string[];
	readonly branches: readonly GitBranchInfo[];
	readonly worktrees: readonly GitWorktree[];
}

export interface GitPullRequest {
	readonly number: number;
	readonly title: string;
	readonly url: string;
	readonly state: 'open' | 'draft' | 'merged' | 'closed';
	readonly checks?: 'passed' | 'failed' | 'pending';
}
