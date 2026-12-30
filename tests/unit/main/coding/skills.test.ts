import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

jest.mock('../../../../src/main/agent/skills/skills_root', () => ({
	skillsRoot: jest.requireActual('node:path').join(jest.requireActual('node:os').tmpdir(), `kucedr-bundled-skills-${process.pid}`, 'user'),
}));
jest.mock('../../../../src/main/plugins/plugins_dirs', () => {
	const { existsSync, readdirSync } = jest.requireActual('node:fs');
	const { join, resolve } = jest.requireActual('node:path');
	const plugins = resolve(__dirname, '../../../../resources/plugins');
	return {
		pluginDirs: () =>
			readdirSync(plugins)
				.sort()
				.filter((id: string) => existsSync(join(plugins, id, 'skills')))
				.map((id: string) => ({
					directory: join(plugins, id, 'skills'),
					plugin: { id, name: id, version: '1.0.0' },
					builtIn: true,
				})),
	};
});

import { frontMatter } from '../../../../src/main/agent/skills/skills_front_matter';
import { inspectSkill } from '../../../../src/main/agent/skills/skills_inspect';
import { lintSkill } from '../../../../src/main/agent/skills/skills_lint';
import { createSkillRegistrySnapshot } from '../../../../src/main/agent/skills/skills_registry';
import { stripFrontmatter } from '../../../../src/main/agent/skills/skills_strip_frontmatter';
import { skillsExecutor } from '../../../../src/main/coding/skills/executor';
import { mountSkills } from '../../../../src/main/coding/skills/mount';
import { offeredSkills } from '../../../../src/main/coding/skills/offered';
import { pluginDirs } from '../../../../src/main/plugins/plugins_dirs';
import { SKILL_HARNESSES } from '../../../../src/shared/skills_types';

const temporary = path.join(os.tmpdir(), `kucedr-bundled-skills-${process.pid}`);
const read = (folder: string): string => fs.readFileSync(path.join(folder, 'SKILL.md'), 'utf8');

// Every skill folder the bundled plugins ship. A name two plugins share loads from the first one.
const folders = pluginDirs('skills').flatMap(({ directory }) =>
	fs
		.readdirSync(directory, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => path.join(directory, entry.name))
);
const bundled = new Map<string, string>();
for (const folder of folders) if (!bundled.has(path.basename(folder))) bundled.set(path.basename(folder), folder);

const supports = (folder: string, harness: string): boolean => {
	const harnesses = (frontMatter(read(folder)).harnesses as string[] | undefined) ?? ['all'];
	return harnesses.includes('all') || harnesses.includes(harness);
};

// The instructions of one skill as the harness gets them, through the convention its adapter uses.
const load = async (harness: string, name: string): Promise<string> => {
	if (harness === 'kucedr') return (await inspectSkill(createSkillRegistrySnapshot(harness), name)).instructions;
	const offered = offeredSkills(harness);
	if (harness === 'cline') {
		const reply = await skillsExecutor(offered)(name, undefined, {} as never);
		const instructions = reply.match(/<command-instructions>\n([\s\S]*)\n<\/command-instructions>/)?.[1];
		if (instructions === undefined) throw new Error(reply);
		return instructions;
	}
	if (harness === 'pi') {
		const skill = offered.find((item) => item.name === name);
		if (!skill) throw new Error(`"${name}" is not among the folders handed to Pi.`);
		return stripFrontmatter(read(skill.folder));
	}
	const mounted = await mountSkills(harness, path.join(temporary, harness), offered);
	return stripFrontmatter(read(path.join(mounted, name)));
};

afterAll(() => fs.rmSync(temporary, { recursive: true, force: true }));

describe('bundled skills', () => {
	it('finds the skills the plugins ship', () => {
		expect(folders.length).toBeGreaterThan(20);
		expect(bundled.has('kucedr')).toBe(true);
	});

	it.each(folders)('%s passes the skill linter', (folder) => {
		expect(lintSkill(folder)).toEqual([]);
	});

	describe.each([...SKILL_HARNESSES])('in the %s harness', (harness) => {
		const expected = [...bundled].filter(([, folder]) => supports(folder, harness));

		it('has skills to load', () => {
			expect(expected.length).toBeGreaterThan(0);
		});

		it.each(expected)('loads %s', async (name, folder) => {
			let instructions: string;
			try {
				instructions = await load(harness, name);
			} catch (error) {
				throw new Error(`Skill "${name}" does not resolve in the ${harness} harness: ${(error as Error).message}`, {
					cause: error,
				});
			}
			expect(instructions).toBe(stripFrontmatter(read(folder)));
		});

		it('is not offered a skill that leaves it out', () => {
			const offered = createSkillRegistrySnapshot(harness).skills.map((skill) => skill.name);
			expect(offered.sort()).toEqual(expected.map(([name]) => name).sort());
		});
	});

	describe('scripts', () => {
		const fixture = path.join(temporary, 'fixture');
		const scripts = folders.flatMap((folder) => {
			const directory = path.join(folder, 'scripts');
			return fs.existsSync(directory)
				? fs
						.readdirSync(directory)
						.filter((file) => file.endsWith('.mjs'))
						.map((file) => path.join(directory, file))
				: [];
		});
		const run = (script: string, ...args: string[]): string =>
			execFileSync(process.execPath, [script, ...args], { cwd: fixture, encoding: 'utf8', stdio: 'pipe' });

		beforeAll(() => {
			fs.mkdirSync(fixture, { recursive: true });
			fs.writeFileSync(path.join(fixture, 'package.json'), '{"name":"fixture","version":"0.1.0","scripts":{"test":"node -e 0"}}');
			fs.writeFileSync(path.join(fixture, 'README.md'), 'Run `npm run test`.\n');
			fs.writeFileSync(path.join(fixture, 'todo.md'), '- [ ] **F-001** First item. `open`\n');
			const git = (...args: string[]): void =>
				void execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: fixture });
			git('init', '--quiet');
			git('add', '--all');
			git('commit', '--quiet', '--message', 'Add the fixture');
		});

		it('ship with the kucedr skill', () => {
			expect(scripts.map((script) => path.basename(script)).sort()).toEqual([
				'benchmark.mjs',
				'changelog.mjs',
				'consistency.mjs',
				'health.mjs',
				'inventory.mjs',
				'notes.mjs',
				'planning.mjs',
			]);
		});

		it.each(scripts)('%s documents itself with --help', (script) => {
			expect(run(script, '--help')).toMatch(/^Usage: node [\s\S]+Example: /);
		});

		it.each(scripts)('%s runs dry and leaves the folder as it was', (script) => {
			const before = execFileSync('git', ['status', '--porcelain'], { cwd: fixture, encoding: 'utf8' });
			const args =
				path.basename(script) === 'benchmark.mjs'
					? ['--task', 'T1', '--contender', 'X', '--fixture', fixture, '--dir', fixture, '--', 'true']
					: [fixture];
			expect(run(script, ...args).trim()).not.toBe('');
			expect(execFileSync('git', ['status', '--porcelain'], { cwd: fixture, encoding: 'utf8' })).toBe(before);
			expect(fs.readdirSync(fixture).sort()).toEqual(['.git', 'README.md', 'package.json', 'todo.md']);
		});
	});
});

it('takes away the links to skills no longer offered and nothing the agent keeps there itself', async () => {
	const home = path.join(temporary, 'links');
	const skill = (name: string): { name: string; description: string; folder: string } => {
		const folder = path.join(temporary, 'sources', name);
		fs.mkdirSync(folder, { recursive: true });
		fs.writeFileSync(path.join(folder, 'SKILL.md'), name);
		return { name, description: name, folder };
	};
	const mounted = await mountSkills('codex', home, [skill('one'), skill('two')]);
	fs.mkdirSync(path.join(mounted, 'own'));
	const moved = { ...skill('two'), folder: skill('three').folder };
	await mountSkills('codex', home, [moved]);
	expect(fs.readdirSync(mounted).sort()).toEqual(['own', 'two']);
	expect(read(path.join(mounted, 'two'))).toBe('three');
	expect(fs.existsSync(path.join(temporary, 'sources', 'one', 'SKILL.md'))).toBe(true);
});
