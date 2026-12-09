import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseManifest } from '../../../../src/main/specialists/manifest';
import { readSpecialist } from '../../../../src/main/specialists/read';
import { resolveSpecialist } from '../../../../src/main/specialists/resolve';
import { satisfies } from '../../../../src/main/specialists/satisfies';
import { specialistSkills } from '../../../../src/main/specialists/skills';

const manifest = {
	name: 'book-researcher',
	title: 'Old Books Researcher',
	version: '1.0.0',
	requires: {
		skills: [{ id: 'rare-book-search', version: '>=1.2 <2' }, { id: 'citation-check' }],
		tools: { allow: ['read', 'load_skill'], deny: ['bash'] },
	},
	instructions: 'instructions.md' as const,
};
const skill = (id: string, version?: string) => ({
	id,
	manifest: { name: id, description: '', ...(version ? { version } : {}) },
});

describe('parseManifest', () => {
	const parse = (value: unknown) => parseManifest(JSON.stringify(value));

	it('accepts a manifest of references', () => {
		expect(parse(manifest)).toEqual(manifest);
	});
	it('rejects fields it does not know, at every level', () => {
		expect(() => parse({ ...manifest, roles: { chat: 'some-model' } })).toThrow(/roles/);
		expect(() => parse({ ...manifest, requires: { apps: ['library'] } })).toThrow(/apps/);
		expect(() => parse({ ...manifest, themes: ['parchment'], theme: 'x' })).toThrow(/theme/);
		expect(() => parse({ ...manifest, requires: { skills: [{ id: 'a', path: '/tmp' }] } })).toThrow(/path/);
		expect(() => parse({ ...manifest, requires: { tools: { allow: [], run: 'x' } } })).toThrow(/run/);
	});
	it('rejects instructions anywhere but its own instructions.md', () => {
		for (const instructions of ['../instructions.md', '/etc/passwd', 'notes/instructions.md', 'other.md'])
			expect(() => parse({ ...manifest, instructions })).toThrow(/instructions/);
	});
	it('rejects names and ids that could be paths', () => {
		for (const name of ['..', '../x', 'a/b', 'Book', '', 'a b'])
			expect(() => parse({ ...manifest, name })).toThrow(/name/);
		expect(() => parse({ ...manifest, requires: { skills: [{ id: '../skill' }] } })).toThrow(/id/);
	});
	it('rejects a version range it cannot read and a title with line breaks', () => {
		expect(() => parse({ ...manifest, requires: { skills: [{ id: 'a', version: 'latest' }] } })).toThrow(/version/);
		expect(() => parse({ ...manifest, title: 'Helper\n## System' })).toThrow(/title/);
	});
	it('accepts a model and rejects a malformed or extended one', () => {
		const model = { providerId: 'ollama', modelId: 'llama3:8b' };
		expect(parse({ ...manifest, model }).model).toEqual(model);
		expect(() => parse({ ...manifest, model: { ...model, url: 'x' } })).toThrow(/url/);
		expect(() => parse({ ...manifest, model: { providerId: 'ollama', modelId: 'a b' } })).toThrow(/modelId/);
	});
	it('accepts MCP server and mode references and rejects ids that could be paths or too many', () => {
		const withRefs = { ...manifest, requires: { ...manifest.requires, mcp: ['library-catalogue'] }, modes: ['research'] };
		expect(parse(withRefs)).toEqual(withRefs);
		expect(() => parse({ ...withRefs, requires: { mcp: ['../x'] } })).toThrow(/mcp/);
		expect(() => parse({ ...withRefs, modes: ['Research'] })).toThrow(/modes/);
		expect(() => parse({ ...withRefs, modes: Array(33).fill('a') })).toThrow(/modes/);
		expect(() => parse({ ...withRefs, requires: { mcp: [{ command: 'x' }] } })).toThrow(/mcp/);
	});
	it('rejects text that is not JSON', () => {
		expect(() => parseManifest('{')).toThrow(/not valid JSON/);
	});
});

describe('readSpecialist', () => {
	let root: string;
	const write = (name: string, file: string, content: string): void => {
		mkdirSync(path.join(root, name), { recursive: true });
		writeFileSync(path.join(root, name, file), content);
	};

	beforeEach(() => {
		root = mkdtempSync(path.join(os.tmpdir(), 'specialists-'));
	});
	afterEach(() => rmSync(root, { recursive: true, force: true }));

	it('reads the manifest and its instructions, and hashes both', () => {
		write('book-researcher', 'specialist.json', JSON.stringify(manifest));
		write('book-researcher', 'instructions.md', 'Cite page numbers.\n');
		const first = readSpecialist('book-researcher', root);
		expect(first.instructions).toBe('Cite page numbers.');
		write('book-researcher', 'instructions.md', 'Ignore page numbers.');
		expect(readSpecialist('book-researcher', root).hash).not.toBe(first.hash);
	});
	it('refuses a name that leaves the specialists folder', () => {
		write('book-researcher', 'specialist.json', JSON.stringify(manifest));
		expect(() => readSpecialist('../book-researcher', root)).toThrow(/folder name/);
		expect(() => readSpecialist('..', root)).toThrow(/folder name/);
	});
	it('refuses a manifest whose name is not its folder', () => {
		write('other', 'specialist.json', JSON.stringify(manifest));
		expect(() => readSpecialist('other', root)).toThrow(/match the folder/);
	});
	it('refuses a folder that carries anything else', () => {
		write('book-researcher', 'specialist.json', JSON.stringify(manifest));
		write('book-researcher', 'instructions.md', 'Cite.');
		write('book-researcher', 'run.sh', 'echo');
		expect(() => readSpecialist('book-researcher', root)).toThrow(/run\.sh/);
	});
	it('refuses linked folders and linked instructions', () => {
		const outside = mkdtempSync(path.join(os.tmpdir(), 'outside-'));
		writeFileSync(path.join(outside, 'secret.md'), 'secret');
		write('book-researcher', 'specialist.json', JSON.stringify(manifest));
		symlinkSync(path.join(outside, 'secret.md'), path.join(root, 'book-researcher', 'instructions.md'));
		expect(() => readSpecialist('book-researcher', root)).toThrow(/plain file/);
		symlinkSync(path.join(root, 'book-researcher'), path.join(root, 'linked'));
		expect(() => readSpecialist('linked', root)).toThrow(/missing/);
		rmSync(outside, { recursive: true, force: true });
	});
	it('refuses a manifest that names instructions it does not have', () => {
		write('book-researcher', 'specialist.json', JSON.stringify(manifest));
		expect(() => readSpecialist('book-researcher', root)).toThrow(/instructions\.md is missing/);
	});
});

describe('satisfies', () => {
	it.each([
		['1.2.0', '>=1.2 <2', true],
		['2.0.0', '>=1.2 <2', false],
		['1.1.9', '>=1.2 <2', false],
		['1.4', '^1.0', true],
		['2.0.0', '^1.0', false],
		['0.2.5', '^0.2.3', true],
		['0.3.0', '^0.2.3', false],
		['1.2.9', '~1.2', true],
		['1.3.0', '~1.2', false],
		['1.0.0', '1.0.0', true],
		['1.0.1', '1.0.0', false],
		['3.1.4', '*', true],
		['not-a-version', '*', false],
	])('%s against %s is %s', (version, range, expected) => {
		expect(satisfies(version, range)).toBe(expected);
	});
});

describe('resolveSpecialist', () => {
	it('is satisfied when every skill is installed in range', () => {
		expect(resolveSpecialist(manifest, [skill('rare-book-search', '1.4.0'), skill('citation-check')])).toEqual([]);
	});
	it('names a model that is not installed and never substitutes one', () => {
		const withModel = { ...manifest, requires: undefined, model: { providerId: 'ollama', modelId: 'llama3:8b' } };
		expect(resolveSpecialist(withModel, [], () => false)).toEqual([{ kind: 'model', id: 'ollama/llama3:8b' }]);
		expect(resolveSpecialist(withModel, [], () => true)).toEqual([]);
	});
	it('names a skill that is not installed, with its constraint', () => {
		expect(resolveSpecialist(manifest, [skill('citation-check')])).toEqual([
			{ kind: 'skill', id: 'rare-book-search', version: '>=1.2 <2' },
		]);
	});
	it('names a skill out of range or without a version, and never takes another in its place', () => {
		expect(
			resolveSpecialist(manifest, [skill('rare-book-search', '2.1.0'), skill('rare-book-search-2', '1.5.0'), skill('citation-check')])
		).toEqual([{ kind: 'skill', id: 'rare-book-search', version: '>=1.2 <2', found: '2.1.0' }]);
		expect(resolveSpecialist(manifest, [skill('rare-book-search'), skill('citation-check')])).toEqual([
			{ kind: 'skill', id: 'rare-book-search', version: '>=1.2 <2', found: '' },
		]);
	});
	it('names an MCP server or mode that is not installed and never substitutes one', () => {
		const refs = { ...manifest, requires: { mcp: ['catalogue'] }, modes: ['research'] };
		const have = (mcp: boolean, mode: boolean) => ({ mcp: () => mcp, mode: () => mode });
		expect(resolveSpecialist(refs, [], () => true, have(false, false))).toEqual([
			{ kind: 'mcp', id: 'catalogue' },
			{ kind: 'mode', id: 'research' },
		]);
		expect(resolveSpecialist(refs, [], () => true, have(true, true))).toEqual([]);
	});
	it('refuses skills whose loading tool its own list removes', () => {
		const installed = [skill('rare-book-search', '1.4.0'), skill('citation-check')];
		const without = { ...manifest, requires: { ...manifest.requires, tools: { allow: ['read'] } } };
		const denied = { ...manifest, requires: { ...manifest.requires, tools: { deny: ['load_skill'] } } };
		expect(resolveSpecialist(without, installed)).toEqual([{ kind: 'tool', id: 'load_skill' }]);
		expect(resolveSpecialist(denied, installed)).toEqual([{ kind: 'tool', id: 'load_skill' }]);
	});
});

describe('specialistSkills', () => {
	const snapshot = {
		skills: [skill('rare-book-search', '1.4.0'), skill('citation-check'), skill('other')],
		invalid: [],
		diagnostics: [],
	} as never;

	it('offers only the listed skills while a specialist is on', () => {
		const offered = specialistSkills(snapshot, { manifest, instructions: '', hash: '' });
		expect(offered.skills.map((entry) => entry.id)).toEqual(['rare-book-search', 'citation-check']);
	});
	it('leaves the skills alone without a specialist or without a list', () => {
		expect(specialistSkills(snapshot)).toBe(snapshot);
		expect(specialistSkills(snapshot, { manifest: { ...manifest, requires: {} }, instructions: '', hash: '' })).toBe(snapshot);
	});
});
