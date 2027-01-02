import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { allowed } from '../../../../src/main/terminal/allowed';

let root: string;
const allow = (folder: string, name: string, permissions: unknown): void => {
	mkdirSync(folder, { recursive: true });
	writeFileSync(path.join(folder, name), JSON.stringify({ permissions }));
};

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'allowed-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('collects what the user, the project and the folders above it let Claude Code do unasked', () => {
	const config = path.join(root, 'config');
	const folder = path.join(root, 'repo', 'app');
	allow(config, 'settings.json', { allow: ['Bash(git push:*)', 'WebFetch'] });
	allow(path.join(folder, '.claude'), 'settings.json', { allow: ['Edit', 'WebFetch'] });
	allow(path.join(folder, '.claude'), 'settings.local.json', { allow: ['Write'] });
	allow(path.join(root, 'repo', '.claude'), 'settings.json', { allow: ['Bash(npm run:*)'] });
	expect(allowed(config, folder).sort()).toEqual(['Bash(git push:*)', 'Bash(npm run:*)', 'Edit', 'WebFetch', 'Write']);
});

it('leaves out only rules that read and those for the app tools', () => {
	allow(root, 'settings.json', {
		allow: [
			'Read(/etc/**)',
			'Glob',
			'Bash(ls:*)',
			'Bash(git diff)',
			'Bash(cat README.md)',
			'mcp__kucedr',
			'mcp__kucedr__*',
			'mcp__*',
			'Bash(git push)',
			'Bash(cat a > b)',
			'Bash(ls && rm -rf x)',
			'Bash(cat $(whoami))',
			'Bash(git diff; rm x)',
			'Bash(find . -delete)',
			'mcp__github__*',
			'ReadMcpResource',
		],
	});
	expect(allowed(root, root)).toEqual([
		'Bash(git push)',
		'Bash(cat a > b)',
		'Bash(ls && rm -rf x)',
		'Bash(cat $(whoami))',
		'Bash(git diff; rm x)',
		'Bash(find . -delete)',
		'mcp__github__*',
		'ReadMcpResource',
	]);
});

it('goes on past settings it cannot read', () => {
	writeFileSync(path.join(root, 'settings.json'), '{ "permissions": ');
	allow(path.join(root, '.claude'), 'settings.json', { allow: 'Edit' });
	allow(path.join(root, '.claude'), 'settings.local.json', { allow: ['Write', 7, null] });
	expect(allowed(root, root)).toEqual(['Write']);
});
