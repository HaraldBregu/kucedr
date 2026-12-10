import type { SkillInfo } from '../../../shared/skills_types';

export function addSkillPrompt(
	prompt: string,
	skills: readonly Pick<SkillInfo, 'name' | 'description'>[]
): string {
	if (skills.length === 0) return prompt;
	return (
		prompt +
		'\n\n# Skills\n\nSkills are instruction packages for specific tasks. When a request matches a skill description below, call `skill` with action `load` and its name before starting the task, then follow its instructions. Do not load skills only to answer questions about them.\n\n' +
		skills.map((skill) => `- \`${skill.name}\` — ${skill.description}`).join('\n')
	);
}
