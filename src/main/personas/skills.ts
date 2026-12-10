import type { SkillRegistrySnapshot } from '../../shared/skills_types';
import type { Persona } from '../../shared/personas';
import { satisfies } from './satisfies';

/** Offers only the skills the persona names: every required one, and each preferred one whose version fits. */
export function personaSkills(snapshot: SkillRegistrySnapshot, persona?: Persona): SkillRegistrySnapshot {
	const required = persona?.manifest.requires?.skills;
	const preferred = persona?.manifest.prefers?.skills;
	if (!required && !preferred) return snapshot;
	return {
		...snapshot,
		skills: snapshot.skills.filter(
			({ id, manifest }) =>
				required?.some((entry) => entry.id === id) ||
				preferred?.some(
					(entry) =>
						entry.id === id &&
						(!entry.version || (manifest.version !== undefined && satisfies(manifest.version, entry.version)))
				)
		),
	};
}
