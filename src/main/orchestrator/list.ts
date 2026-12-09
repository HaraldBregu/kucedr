import type { PresetInfo } from '../../shared/orchestrator';
import { allPresets } from './all';
import { planPreset } from './plan';
import { getActivePresets } from './state';

export function listPresets(): PresetInfo[] {
	const active = new Map(getActivePresets().map((entry) => [entry.id, entry]));
	return allPresets().map((preset) => {
		const base = { id: preset.id, name: preset.name, switches: Object.keys(preset.switches) };
		const on = active.get(preset.id);
		return on
			? { ...base, active: true, changes: on.changes, missing: [] }
			: { ...base, active: false, ...planPreset(preset) };
	});
}
