import path from 'node:path';

// Claude Code's own rules for places it must stay out of: its file tools refuse them, its searches leave them out and a message that
// names a file in one with @ goes without it.
// A path from the root starts with two slashes there, and a Windows drive is written as its letter. A bracket would start a set of
// characters, so ? takes its place, which stands for any one character. A subagent in a git worktree of its own would have an
// excluded folder's files at another path.
// stores: where Kucedr keeps keys and sign-ins, folders and files; of its MCP folder only the settings, since an agent may work on the
// servers next to them.
export function claudeDenies(excluded: readonly string[], stores: readonly string[]): string[] {
	const closed = stores.map((store) => (path.basename(store) === 'mcp' ? path.join(store, '*.json*') : store));
	const root = (place: string): string =>
		place
			.replace(/^([a-z]):/i, (_drive, letter: string) => `/${letter.toLowerCase()}`)
			.replaceAll('\\', '/')
			.replace(/[[\]{}]/g, '?');
	const rules = [
		...excluded.flatMap((folder) => [`Read(/${root(folder)}/**)`, `Edit(/${root(folder)}/**)`]),
		...closed.flatMap((place) => ['', '/**'].flatMap((end) => [`Read(/${root(place)}${end})`, `Edit(/${root(place)}${end})`])),
	];
	return excluded.length ? [...rules, 'Agent(isolation:worktree)'] : rules;
}
