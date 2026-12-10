import { createSkillRegistrySnapshot } from '../../agent/skills';
import type { HostSkill } from '../host/protocol';

// The user's and the plugins' skills that load in one harness, from the registry the chat agent uses.
// A harness's own skills are not offered back to it; it already has them.
export function offeredSkills(harness: string): HostSkill[] {
	return createSkillRegistrySnapshot(harness)
		.skills.filter((skill) => skill.source !== harness)
		.map((skill) => ({
		name: skill.name,
		description: skill.description,
		...(skill.manifest.version ? { version: skill.manifest.version } : {}),
		folder: skill.folderPath,
	}));
}
