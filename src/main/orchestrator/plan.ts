import type { Preset, PresetChange, PresetPlan } from '../../shared/orchestrator';
import { presetSwitch } from './switch';

export function planPreset(preset: Preset): PresetPlan {
	const changes: PresetChange[] = [];
	const missing: string[] = [];
	for (const [id, to] of Object.entries(preset.switches)) {
		const from = presetSwitch(id)?.get();
		if (from === undefined) missing.push(id);
		else if (from !== to) changes.push({ id, from, to });
	}
	return { changes, missing };
}
