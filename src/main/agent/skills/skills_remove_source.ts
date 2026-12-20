import { skillSourcesStore } from './skills_sources_store';

/** Unlinks a folder the user added; its files stay where they are. */
export function removeSource(id: string): void {
	const folders = skillSourcesStore.get('folders');
	if (!folders.some((folder) => folder.id === id))
		throw new Error(`Unknown linked folder "${id}".`);
	skillSourcesStore.set(
		'folders',
		folders.filter((folder) => folder.id !== id)
	);
	skillSourcesStore.set(
		'enabled',
		skillSourcesStore.get('enabled').filter((entry) => entry !== id)
	);
}
