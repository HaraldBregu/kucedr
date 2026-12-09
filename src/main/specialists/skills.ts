import type { SkillRegistrySnapshot } from '../../shared/skills_types';
import type { Specialist } from '../../shared/specialists';

export function specialistSkills(
	snapshot: SkillRegistrySnapshot,
	specialist?: Specialist
): SkillRegistrySnapshot {
	const wanted = specialist?.manifest.requires?.skills?.map((skill) => skill.id);
	return wanted
		? { ...snapshot, skills: snapshot.skills.filter((skill) => wanted.includes(skill.id)) }
		: snapshot;
}
