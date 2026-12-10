import path from 'node:path';
import type { Preset } from '../../shared/presets';
import { disabledPlugins } from '../plugins/plugins_disabled';
import { scanPlugins } from '../plugins/plugins_scan';
import { readPreset } from './read';
import { getCustomPresets } from './state';

export function allPresets(): readonly Preset[] {
	const disabled = disabledPlugins();
	const fromPlugins = scanPlugins().flatMap(({ id, directory, manifest }) => {
		if (!manifest || disabled.has(id)) return [];
		return manifest.contributes.presets.flatMap((presetId) => {
			try {
				return [
					{ id: `${id}:${presetId}`, ...readPreset(path.join(directory, 'presets', presetId)) },
				];
			} catch (error) {
				console.warn(`[presets] Invalid preset ${id}/${presetId}`, error);
				return [];
			}
		});
	});
	return [...fromPlugins, ...getCustomPresets()];
}
