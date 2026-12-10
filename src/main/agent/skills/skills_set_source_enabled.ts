import { SKILL_EXTERNAL_SOURCES } from '../../../shared/skills_types';
import { skillSourcesStore } from './skills_sources_store';

export function setSourceEnabled(id: string, enabled: boolean): void {
	if (!SKILL_EXTERNAL_SOURCES.some((source) => source.id === id))
		throw new Error(`Unknown skill source "${id}".`);
	const current = new Set(skillSourcesStore.get('enabled'));
	if (enabled) current.add(id);
	else current.delete(id);
	skillSourcesStore.set('enabled', [...current]);
}
