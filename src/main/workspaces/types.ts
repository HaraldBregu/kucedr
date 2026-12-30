export interface Workspace {
	readonly id: string;
	readonly root: string;
	readonly files: string;
	// Only in a chat with a worktree of its own: the git folder that worktree shares, which its commands may write.
	readonly git?: string;
	readonly sessions: string;
	readonly library: string;
	readonly memory: string;
	readonly rag: string;
	readonly browser: string;
	readonly coder: string;
	readonly settings: string;
	readonly partition: string;
	// A sealed case: its own memory, knowledge, Library and case log under `case`.
	readonly case?: string;
}
