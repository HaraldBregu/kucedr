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
