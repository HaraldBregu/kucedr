import type { PersonaDependency, PersonaManifest } from '../../shared/personas';
import type { SkillInfo } from '../../shared/skills_types';
import { disabledPlugins } from '../plugins/plugins_disabled';
import { scanPlugins } from '../plugins/plugins_scan';
import { listThemes } from '../plugins/themes';
import { modelInstalled } from './installed';
import type { PersonaReferences } from './resolve';

/** Everything the persona names, whether it is installed, and for models and themes the plugin that brings them. */
export function personaDependencies(
	manifest: PersonaManifest,
	skills: readonly Pick<SkillInfo, 'id'>[],
	has: PersonaReferences
): PersonaDependency[] {
	const disabled = disabledPlugins();
	const plugins = new Map(scanPlugins().map((plugin) => [plugin.id, plugin]));
	const plugin = (id: string): PersonaDependency['plugin'] => ({
		id,
		name: plugins.get(id)?.manifest?.title,
		installed: plugins.has(id) && !disabled.has(id),
	});
	const dependencies: PersonaDependency[] = [];
	for (const [refs, required] of [
		[manifest.requires, true],
		[manifest.prefers, false],
	] as const) {
		for (const model of refs?.models ?? [])
			dependencies.push({
				kind: 'model',
				id: `${model.providerId}/${model.modelId}`,
				modelKind: model.kind ?? 'text',
				required,
				installed: modelInstalled(model),
				plugin: plugin(
					model.plugin ??
						[...plugins.values()].find((entry) => entry.manifest?.provider?.providerId === model.providerId)?.id ??
						model.providerId
				),
			});
		for (const { id } of refs?.skills ?? [])
			dependencies.push({ kind: 'skill', id, required, installed: skills.some((skill) => skill.id === id) });
		for (const id of refs?.mcp ?? []) dependencies.push({ kind: 'mcp', id, required, installed: has.mcp(id) });
		for (const id of refs?.modes ?? []) dependencies.push({ kind: 'mode', id, required, installed: has.mode(id) });
		for (const id of refs?.apps ?? []) dependencies.push({ kind: 'app', id, required, installed: has.app(id) });
		for (const id of refs?.scripts ?? []) dependencies.push({ kind: 'script', id, required, installed: has.script(id) });
	}
	if (manifest.theme) {
		const [pluginId] = manifest.theme.split('/');
		dependencies.push({
			kind: 'theme',
			id: manifest.theme,
			required: false,
			installed: listThemes().some((theme) => theme.enabled && `${theme.plugin.id}/${theme.id}` === manifest.theme),
			plugin: plugin(pluginId),
		});
	}
	return dependencies;
}
