import type { SkillInfo } from '@shared/skills_types';

export function loadable(skills: readonly SkillInfo[]): SkillInfo[] {
	return skills.filter(
		(skill) =>
			!skill.diagnostics?.some((issue) => issue.level === 'error') &&
			(!skill.manifest.harnesses || skill.manifest.harnesses.some((id) => id === 'all' || id === 'kucedr'))
	);
}
