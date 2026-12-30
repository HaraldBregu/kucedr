export interface GitBranchInfo {
	readonly name: string;
	// Set when the branch is only on a remote so far, such as origin.
	readonly remote?: string;
}

export interface GitCommit {
	readonly id: string;
	readonly title: string;
}

export interface GitFile {
	readonly path: string;
	// The name it had before.
	readonly from?: string;
	// Whether its changes go into the next commit; partly when it changed again since.
	readonly staged: boolean | 'partly';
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
	// Where a push goes. Missing without a remote, and where the app may not go online.
	readonly remote?: string;
	readonly ahead: number;
	readonly behind: number;
	// The newest of the commits to push and to pull.
	readonly unpushed: readonly GitCommit[];
	readonly unpulled: readonly GitCommit[];
	// How many files are changed, and the first of them.
	readonly changed: number;
	readonly files: readonly GitFile[];
	readonly staged: number;
	readonly unstaged: number;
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
