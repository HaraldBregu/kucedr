import type { PresetInfo } from '../../shared/orchestrator';
import { PRESETS } from './builtin';
import { planPreset } from './plan';
import { getActivePreset } from './state';

export function listPresets(): PresetInfo[] {
	const active = getActivePreset();
	return PRESETS.map((preset) =>
		preset.id === active?.id
			? { id: preset.id, active: true, changes: active.changes, missing: [] }
			: { id: preset.id, active: false, ...planPreset(preset) }
	);
}
