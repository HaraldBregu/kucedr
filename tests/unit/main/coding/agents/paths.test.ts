import { homedir } from 'node:os';
import path from 'node:path';
import { excluded } from '../../../../../src/main/coding/agents/excluded';
import { hidden } from '../../../../../src/main/coding/agents/hidden';
import { nearest } from '../../../../../src/main/coding/agents/nearest';
import type { HostRun } from '../../../../../src/main/coding/host/protocol';

const run = { cwd: '/work/app', hidden: ['/data/keys', path.join(homedir(), '.secret')], excluded: ['/work/app/private'] } as unknown as HostRun;

describe('a folder with keys', () => {
	it.each([
		['the folder', { path: '/data/keys' }],
		['a file in it', { file_path: '/data/keys/openai.json' }],
		['a path that climbs to it', { path: '../../data/keys/a' }],
		['a path through dots', { path: '/work/../data/./keys/a' }],
		['the home sign', { path: '~/.secret/token' }],
		['a file address', { path: 'file:///data/keys/a%20b' }],
		['a mention', { path: '@/data/keys/a' }],
		['a path deep in the input', { files: [{ path: 'a.ts' }, { path: '/data/keys/a' }] }],
		['a bare path', '/data/keys/a'],
		['a search that starts above it', { pattern: 'sk-', path: '/data' }],
		['a search from the root', { pattern: 'sk-', path: '/' }],
	])('is seen behind %s', (_name, input) => {
		expect(hidden(run, input)).toBe(true);
	});

	it.each([
		['a file beside it', { path: '/data/keys-old/a' }],
		['a file of the project', { file_path: 'src/a.ts' }],
		['a search in the project', { pattern: '/data/key', path: 'src' }],
		['a search in the working folder', { pattern: 'sk-' }],
		['nothing', undefined],
		['a number', { limit: 3 }],
	])('is not taken for %s', (_name, input) => {
		expect(hidden(run, input)).toBe(false);
	});
});

describe('a folder the workspace excludes', () => {
	it.each([
		['a file in it', { file_path: 'private/plan.md' }],
		['the whole path', { path: '/work/app/private' }],
		['one of many', { files: ['a.ts', 'private/plan.md'] }],
		['a list of ranges', { file_paths: [{ path: 'private/plan.md', start: 1 }] }],
		['a patch that adds to it', { input: '*** Begin Patch\n*** Add File: private/new.md\n+x\n*** End Patch' }],
		['a patch that moves a file into it', { input: '*** Begin Patch\n*** Update File: a.md\n*** Move to: private/a.md\n*** End Patch' }],
		['a patch by itself', '*** Begin Patch\n*** Delete File: private/plan.md\n*** End Patch'],
	])('is seen in %s', (_name, input) => {
		expect(excluded(run, input)).toBe(true);
	});

	it.each([
		['words that name it', { content: 'private/plan.md', query: 'private' }],
		['a file beside it', { path: 'private-notes.md' }],
		['a patch that only mentions it', { input: '*** Begin Patch\n*** Update File: a.md\n+see private/plan.md\n*** End Patch' }],
	])('is not taken for %s', (_name, input) => {
		expect(excluded(run, input)).toBe(false);
	});

	it('is none where the workspace excludes nothing', () => {
		expect(excluded({ ...run, excluded: undefined }, { path: 'private/plan.md' })).toBe(false);
	});
});

it('takes the effort nearest to the wanted one', () => {
	expect(nearest('high', ['low', 'high'])).toBe('high');
	expect(nearest('max', ['low', 'medium', 'high'])).toBe('high');
	expect(nearest('none', ['low', 'medium'])).toBe('low');
	expect(nearest('high', [])).toBeUndefined();
});
