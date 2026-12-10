import { SKILL_EXTERNAL_SOURCES, type SkillInfo } from '@shared/skills_types';

/** The plugin or harness a skill comes from, or `local` for the user's own folder. */
export function skillSourceLabel(skill: SkillInfo, local: string): string {
	return (
		skill.plugin?.name ??
		SKILL_EXTERNAL_SOURCES.find((source) => source.id === skill.source)?.name ??
		local
	);
}
