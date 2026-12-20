import { externalSources } from './skills_sources';
import { skillSourcesStore } from './skills_sources_store';

export function setSourceEnabled(id: string, enabled: boolean): void {
	if (!externalSources().some((source) => source.id === id))
		throw new Error(`Unknown skill source "${id}".`);
	const current = new Set(skillSourcesStore.get('enabled'));
	if (enabled) current.add(id);
	else current.delete(id);
	skillSourcesStore.set('enabled', [...current]);
}
