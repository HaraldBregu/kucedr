import path from 'node:path';
import { claudeDenies } from '../../../../src/main/shared/claude_denies';

const reads = (rules: readonly string[]): string[] => rules.filter((rule) => rule.startsWith('Read('));

it('closes an excluded folder to reads and edits, and to a subagent in a worktree of its own', () => {
	expect(claudeDenies(['/work/private'], [])).toEqual(['Read(//work/private/**)', 'Edit(//work/private/**)', 'Agent(isolation:worktree)']);
	expect(claudeDenies([], [])).toEqual([]);
});

it.each([
	['/work/[old] site/private', '//work/?old? site/private/**'],
	['/work/[draft/private', '//work/?draft/private/**'],
	['/work/{a,b}/private', '//work/?a,b?/private/**'],
	['C:\\work\\private', '//c/work/private/**'],
])('writes %s so that no character of it is read as a pattern', (folder, pattern) => {
	expect(reads(claudeDenies([folder], []))).toEqual([`Read(${pattern})`]);
});

it('closes a place with keys as a file and as a folder, and only the settings of the MCP servers', () => {
	const deny = claudeDenies([], ['/data/coder/credentials.json', path.join('/data', 'mcp')]);
	expect(deny.slice(0, 4)).toEqual(['Read(//data/coder/credentials.json)', 'Edit(//data/coder/credentials.json)', 'Read(//data/coder/credentials.json/**)', 'Edit(//data/coder/credentials.json/**)']);
	expect(reads(deny).slice(2)).toEqual(['Read(//data/mcp/*.json*)', 'Read(//data/mcp/*.json*/**)']);
});
