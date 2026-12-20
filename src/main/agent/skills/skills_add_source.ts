import path from 'node:path';
import { externalSources } from './skills_sources';
import { skillSourcesStore } from './skills_sources_store';
import { pickDirectories } from './skills_pick_directories';
import { skillsRoot } from './skills_root';
import { samePathOrWithin } from '../permissions/same_path_or_within';

/** Links a folder of skills, read in place like another harness's folder; undefined when the dialog is cancelled. */
export async function addSource(): Promise<string | undefined> {
	const picked = await pickDirectories({
		title: 'Choose a folder of skills to link',
		properties: ['openDirectory'],
	});
	if (!picked) return undefined;
	const directory = path.resolve(picked[0]);
	if (samePathOrWithin(directory, skillsRoot))
		throw new Error('Kucedr already reads its own skills folder.');
	const sources = externalSources();
	const linked = sources.find((source) => path.resolve(source.directory) === directory);
	if (linked) throw new Error(`This folder is already linked as ${linked.name}.`);
	// A folder named `skills` is named after its parent: ~/.agents/skills reads as agents.
	const base = path.basename(directory);
	const named = base.toLowerCase() === 'skills' ? path.basename(path.dirname(directory)) : base;
	const name = named.replace(/^\.+/, '') || base;
	const slug =
		name
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '') || 'folder';
	const taken = new Set(['user', 'plugin', ...sources.map((source) => source.id)]);
	let id = slug;
	for (let suffix = 2; taken.has(id); suffix++) id = `${slug}-${suffix}`;
	skillSourcesStore.set('folders', [...skillSourcesStore.get('folders'), { id, name, directory }]);
	skillSourcesStore.set('enabled', [...skillSourcesStore.get('enabled'), id]);
	return id;
}
