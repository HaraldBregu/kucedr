import type { PresetInfo } from '../../shared/presets';
import { allPresets } from './all';
import { planPreset } from './plan';
import { getActivePresets, getCustomPresets } from './state';

export function listPresets(): PresetInfo[] {
	const active = new Map(getActivePresets().map((entry) => [entry.id, entry]));
	const custom = new Set(getCustomPresets().map((preset) => preset.id));
	const presets = allPresets();
	const listed = presets.map((preset) => {
		const base = {
			id: preset.id,
			name: preset.name,
			description: preset.description,
			custom: custom.has(preset.id),
			switches: Object.keys(preset.switches),
		};
		const on = active.get(preset.id);
		return on
			? { ...base, active: true, changes: on.changes, missing: [] }
			: { ...base, active: false, ...planPreset(preset) };
	});
	const orphans = [...active.values()]
		.filter((entry) => !presets.some((preset) => preset.id === entry.id))
		.map((entry) => ({
			id: entry.id,
			name: entry.id,
			custom: false,
			switches: entry.changes.map((change) => change.id),
			active: true,
			changes: entry.changes,
			missing: [],
		}));
	return [...listed, ...orphans];
}
