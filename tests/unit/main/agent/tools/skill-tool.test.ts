import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { skillTool } from '../../../../../src/main/agent/tools/skills/skill';
import type {
	SkillInfo,
	SkillRegistrySnapshot,
} from '../../../../../src/shared/skills_types';

function skill(name: string, overrides: Partial<SkillInfo> = {}): SkillInfo {
	return {
		id: name,
		name,
		description: `${name} description`,
		folderPath: `/skills/${name}`,
		manifest: { name, description: `${name} description` },
		source: 'user',
		trust: 'user-controlled',
		hash: `${name}-hash`,
		...overrides,
	};
}

it('lists the names and descriptions of available skills', async () => {
	const snapshot: SkillRegistrySnapshot = {
		skills: [skill('writer'), skill('researcher')],
		invalid: [],
		diagnostics: [],
	};
	const tool = skillTool(snapshot, jest.fn(), jest.fn())!;

	expect(tool).toMatchObject({ id: 'skill', name: 'Skill' });
	expect(() => tool.parseInput({ action: 'load', name: 'unknown' })).toThrow();
	expect(() => tool.parseInput({})).toThrow();
	await expect(tool.run(tool.parseInput({ action: 'list' }))).resolves.toEqual({
		skills: [
			{ name: 'writer', description: 'writer description' },
			{ name: 'researcher', description: 'researcher description' },
		],
	});
	await expect(tool.run({ action: 'load' })).rejects.toThrow('load needs name');
});

it('is absent when no skill is installed', () => {
	expect(skillTool({ skills: [], invalid: [], diagnostics: [] }, jest.fn(), jest.fn())).toBeUndefined();
});

it('hands the loaded skill to the run and unloads only what is loaded', async () => {
	const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-skill-tool-')));
	const folderPath = path.join(root, 'writer');
	fs.mkdirSync(folderPath);
	fs.writeFileSync(path.join(folderPath, 'SKILL.md'), '---\nname: writer\ndescription: Writes.\n---\n\nWrite short sentences.\n');
	const onActivate = jest.fn();
	const onUnload = jest.fn((name: string) => (name === 'writer' ? ['user:writer'] : []));
	try {
		const tool = skillTool({ skills: [skill('writer', { folderPath }), skill('reader')], invalid: [], diagnostics: [] }, onActivate, onUnload)!;
		const loaded = (await tool.run({ action: 'load', name: 'writer' })) as Record<string, unknown>;
		expect(loaded).toMatchObject({ activated: true, name: 'writer' });
		expect(JSON.stringify(loaded)).not.toContain('Write short sentences.');
		expect(onActivate).toHaveBeenCalledWith(expect.objectContaining({ name: 'writer', instructions: expect.stringContaining('Write short sentences.') }));
		await expect(tool.run({ action: 'unload', name: 'writer' })).resolves.toEqual({ unloaded: true, ids: ['user:writer'] });
		await expect(tool.run({ action: 'unload', name: 'reader' })).rejects.toThrow('Skill "reader" is not loaded.');
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});
