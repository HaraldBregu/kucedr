import type { SkillInfo } from '@shared/skills_types';

/** The plugin or linked folder a skill comes from, or `local` for the user's own folder. */
export function skillSourceLabel(skill: SkillInfo, local: string): string {
	return skill.plugin?.name ?? skill.sourceName ?? local;
}
