import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-skills-')));
const home = path.join(root, 'home');
const data = path.join(root, 'data');
jest.spyOn(os, 'homedir').mockReturnValue(home);
process.env.KUCEDR_E2E_DATA_ROOT = data;

const mockPick = jest.fn();
jest.mock('../../../../../src/main/agent/skills/skills_pick_directories', () => ({
	pickDirectories: (...args: unknown[]) => mockPick(...args),
}));
jest.mock('../../../../../src/main/plugins/plugins_bundled_root', () => ({ bundledPluginsRoot: () => '/no-bundled-plugins' }));

import { addSource } from '../../../../../src/main/agent/skills/skills_add_source';
import { deleteSkill } from '../../../../../src/main/agent/skills/skills_delete';
import { downloadSkill } from '../../../../../src/main/agent/skills/skills_download';
import { importSkills } from '../../../../../src/main/agent/skills/skills_import';
import { SKILL_PACKAGE_MAX_DEPTH, SKILL_PACKAGE_MAX_FILES } from '../../../../../src/main/agent/skills/skills_limits';
import { list } from '../../../../../src/main/agent/skills/skills_list';
import { removeSource } from '../../../../../src/main/agent/skills/skills_remove_source';
import { setSourceEnabled } from '../../../../../src/main/agent/skills/skills_set_source_enabled';
import { skillSourcesStore } from '../../../../../src/main/agent/skills/skills_sources_store';
import { validateSkillPackage } from '../../../../../src/main/agent/skills/skills_validate_package';
import { pluginsStore } from '../../../../../src/main/plugins/plugins_store';
import { refreshPlugins } from '../../../../../src/main/plugins/plugins_scan';

const own = path.join(data, 'skills');
const write = (file: string, content = 'x'): string => {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, content);
	return file;
};
const skill = (folder: string, name = path.basename(folder)): string => path.dirname(write(path.join(folder, 'SKILL.md'), `---\nname: ${name}\ndescription: Tidies a folder.\n---\nDo it.\n`));
const ids = (): string[] => list().map(({ id }) => id);

beforeEach(() => {
	for (const folder of [home, own]) fs.mkdirSync(folder, { recursive: true });
	refreshPlugins();
});
afterEach(() => {
	skillSourcesStore.set('folders', []);
	skillSourcesStore.set('enabled', []);
	pluginsStore.set('enabled', []);
	fs.rmSync(root, { recursive: true, force: true });
});
afterAll(() => jest.restoreAllMocks());

describe('deleting a skill', () => {
	it('removes that folder and no other', () => {
		skill(path.join(own, 'tidy'));
		skill(path.join(own, 'tidy-more'));
		expect(deleteSkill('tidy')).toEqual({ id: 'tidy', name: 'tidy', deleted: true });
		expect(fs.readdirSync(own)).toEqual(['tidy-more']);
	});

	it('never touches a skill read from another folder of the user', () => {
		const folder = skill(path.join(home, 'work', 'tidy'));
		skillSourcesStore.set('folders', [{ id: 'work', name: 'work', directory: path.dirname(folder) }]);
		skillSourcesStore.set('enabled', ['work']);
		expect(ids()).toEqual(['work:tidy']);
		expect(() => deleteSkill('work:tidy')).toThrow(folder);
		expect(fs.existsSync(folder)).toBe(true);
	});

	it('never touches a skill that came with a plugin', () => {
		const plugin = path.join(data, 'plugins', 'notes');
		write(path.join(plugin, 'manifest.json'), JSON.stringify({ schemaVersion: 5, id: 'notes', title: 'Notes', version: '1.0.0', description: 'Keeps notes.', author: 'Ada' }));
		const folder = skill(path.join(plugin, 'skills', 'tidy'));
		pluginsStore.set('enabled', ['notes']);
		refreshPlugins();
		expect(list()).toMatchObject([{ id: 'tidy', source: 'plugin' }]);
		expect(() => deleteSkill('tidy')).toThrow('Notes');
		expect(fs.existsSync(folder)).toBe(true);
	});

	it.each(['', '.', '..', '../plugins', '/'])('refuses %j, which is no skill', (id) => {
		skill(path.join(own, 'tidy'));
		expect(() => deleteSkill(id)).toThrow();
		expect(ids()).toEqual(['tidy']);
	});

	it('removes one that is damaged', () => {
		write(path.join(own, 'broken', 'SKILL.md'), 'no front matter');
		expect(deleteSkill('broken')).toMatchObject({ deleted: true });
		expect(fs.readdirSync(own)).toEqual([]);
	});
});

describe('linking a folder of skills', () => {
	const link = (folder: string): Promise<string | undefined> => {
		mockPick.mockResolvedValue([folder]);
		return addSource();
	};

	it('lists its skills in place, and leaves its files there once unlinked', async () => {
		const folder = skill(path.join(home, '.team', 'skills', 'tidy'));
		await expect(link(path.dirname(folder))).resolves.toBe('team');
		expect(ids()).toEqual(['team:tidy']);
		setSourceEnabled('team', false);
		expect(ids()).toEqual([]);
		setSourceEnabled('team', true);
		removeSource('team');
		expect(ids()).toEqual([]);
		expect(fs.existsSync(folder)).toBe(true);
		expect(skillSourcesStore.get('enabled')).toEqual([]);
	});

	it('gives each folder a name of its own', async () => {
		await expect(link(path.join(home, 'a', 'Team'))).resolves.toBe('team');
		await expect(link(path.join(home, 'b', 'team'))).resolves.toBe('team-2');
		await expect(link(path.join(home, 'user'))).resolves.toBe('user-2');
		await expect(link(path.join(home, '技能'))).resolves.toBe('folder');
	});

	it('refuses the folder of the app, one linked before, and does nothing when the user cancels', async () => {
		await expect(link(own)).rejects.toThrow();
		await expect(link(path.join(own, 'tidy'))).rejects.toThrow();
		await link(path.join(home, 'team'));
		await expect(link(path.join(home, 'team'))).rejects.toThrow('team');
		mockPick.mockResolvedValue(undefined);
		await expect(addSource()).resolves.toBeUndefined();
		expect(skillSourcesStore.get('folders')).toHaveLength(1);
	});

	it('refuses to switch or unlink a folder it does not know', () => {
		expect(() => setSourceEnabled('nope', true)).toThrow('nope');
		expect(() => removeSource('nope')).toThrow('nope');
	});
});

describe('taking a skill out and in', () => {
	it('copies a skill to the picked folder and never over another', async () => {
		skill(path.join(own, 'tidy'));
		const target = path.join(home, 'Desktop');
		fs.mkdirSync(target);
		mockPick.mockResolvedValue([target]);
		await expect(downloadSkill('tidy')).resolves.toEqual({ id: 'tidy', name: 'tidy', destinationPath: path.join(target, 'tidy') });
		expect(fs.existsSync(path.join(target, 'tidy', 'SKILL.md'))).toBe(true);
		write(path.join(target, 'tidy', 'mine.txt'));
		await expect(downloadSkill('tidy')).rejects.toThrow(path.join(target, 'tidy'));
		expect(fs.existsSync(path.join(target, 'tidy', 'mine.txt'))).toBe(true);
		mockPick.mockResolvedValue(undefined);
		await expect(downloadSkill('tidy')).resolves.toBeUndefined();
	});

	it('takes in the good ones, says why it left the others, and leaves nothing half done', async () => {
		write(path.join(root, 'secret.txt'), 'secret');
		const good = skill(path.join(home, 'in', 'good'));
		const escaping = skill(path.join(home, 'in', 'escaping'));
		fs.symlinkSync(path.join(root, 'secret.txt'), path.join(escaping, 'notes.txt'));
		const none = path.join(home, 'in', 'none');
		fs.mkdirSync(none);
		skill(path.join(own, 'known'));
		const known = skill(path.join(home, 'in', 'known'));
		mockPick.mockResolvedValue([good, escaping, none, known]);
		const result = await importSkills();
		expect(result?.imported.map(({ id }) => id)).toEqual(['good']);
		expect(result?.skipped.map(({ name }) => name)).toEqual(['escaping', 'none', 'known']);
		expect(result?.skipped.every(({ reason }) => reason.length > 0)).toBe(true);
		expect(fs.readdirSync(own).sort()).toEqual(['good', 'known']);
	});
});

describe('the size of a skill', () => {
	it('is held to a number of files and a depth', () => {
		const many = skill(path.join(home, 'many'));
		for (let index = 0; index < SKILL_PACKAGE_MAX_FILES; index += 1) write(path.join(many, 'assets', `${index}.txt`));
		expect(() => validateSkillPackage(many)).toThrow(String(SKILL_PACKAGE_MAX_FILES));
		const deep = skill(path.join(home, 'deep'));
		write(path.join(deep, ...Array.from({ length: SKILL_PACKAGE_MAX_DEPTH + 1 }, (_, index) => `d${index}`), 'a.txt'));
		expect(() => validateSkillPackage(deep)).toThrow(String(SKILL_PACKAGE_MAX_DEPTH));
		const small = skill(path.join(home, 'small'));
		write(path.join(small, 'references', 'a.md'));
		expect(() => validateSkillPackage(small)).not.toThrow();
	});
});
