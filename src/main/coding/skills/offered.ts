import { createSkillRegistrySnapshot } from '../../agent/skills';
import type { HostSkill } from '../host/protocol';

// The user's and the plugins' skills that load in one harness, from the registry the chat agent uses.
// A harness runs under the home Kucedr gives it, so the skills in the user's own Claude or Codex folder are offered to it too.
// One skill per name, the one the chat agent loads: the user's, then a plugin's, then another source's.
export function offeredSkills(harness: string): HostSkill[] {
	return createSkillRegistrySnapshot(harness)
		.skills.filter((skill, index, all) => all.findIndex((other) => other.name === skill.name) === index)
		.map((skill) => ({
		name: skill.name,
		description: skill.description,
		...(skill.manifest.version ? { version: skill.manifest.version } : {}),
		folder: skill.folderPath,
	}));
}
