import { z } from 'zod';
import { tool } from '../tool';
import { inspectSkill } from '../../skills';
import type { SkillLoadResult, SkillRegistrySnapshot } from '../../../../shared/skills_types';
import type { Tool } from '../../types';

export function skillTool(
	snapshot: SkillRegistrySnapshot,
	onActivate: (skill: SkillLoadResult) => void
): Tool | undefined {
	const names = snapshot.skills.map((skill) => skill.name);
	if (names.length === 0) return undefined;
	return tool({
		id: 'skill',
		category: 'skill',
		name: 'Skill',
		description:
			'Load an agent skill for a task it covers. action load activates one skill by exact name when the request matches its description or the user asks for it; its instructions and resource root arrive on the next model turn. action list returns the available skills with their descriptions: use it when the name of a skill suggests it may cover the task and its description is needed to decide, or when the user asks to list or inspect skills.',
		readOnly: true,
		inputSchema: z.object({
			action: z.enum(['load', 'list']),
			name: z
				.enum(names as [string, ...string[]])
				.optional()
				.describe('load: the exact skill name to activate.'),
		}),
		execute: async ({ action, name }) => {
			if (action === 'list')
				return {
					skills: snapshot.skills
						.filter((skill, index) => names.indexOf(skill.name) === index)
						.map(({ name, description }) => ({ name, description })),
				};
			if (!name) throw new Error('load needs name.');
			const skill = await inspectSkill(snapshot, name);
			onActivate(skill);
			return {
				activated: true,
				id: skill.id,
				name: skill.name,
				canonicalRoot: skill.canonicalRoot,
				hash: skill.hash,
				resources: skill.resources,
				warnings: skill.warnings,
			};
		},
	});
}
