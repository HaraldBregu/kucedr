import { OWN_SKILL_HARNESS, type SkillInfo } from '@shared/skills_types';
import { skillLoads } from '@shared/skill_loads';

export function loadable(skills: readonly SkillInfo[]): SkillInfo[] {
	return skills.filter(
		(skill) =>
			!skill.diagnostics?.some((issue) => issue.level === 'error') &&
			skillLoads(skill.manifest.harnesses, OWN_SKILL_HARNESS)
	);
}
