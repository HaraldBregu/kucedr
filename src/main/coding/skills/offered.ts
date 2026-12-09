import { createSkillRegistrySnapshot } from '../../agent/skills';
import type { HostSkill } from '../host/protocol';

// The user's and the plugins' skills that load in one harness, from the registry the chat agent uses.
export function offeredSkills(harness: string): HostSkill[] {
	return createSkillRegistrySnapshot(harness).skills.map((skill) => ({
		name: skill.name,
		description: skill.description,
		...(skill.manifest.version ? { version: skill.manifest.version } : {}),
		folder: skill.folderPath,
	}));
}
