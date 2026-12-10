import type { SkillRegistrySnapshot } from '../../shared/skills_types';
import type { Persona } from '../../shared/personas';

export function personaSkills(
	snapshot: SkillRegistrySnapshot,
	persona?: Persona
): SkillRegistrySnapshot {
	const wanted = persona?.manifest.requires?.skills?.map((skill) => skill.id);
	return wanted
		? { ...snapshot, skills: snapshot.skills.filter((skill) => wanted.includes(skill.id)) }
		: snapshot;
}
