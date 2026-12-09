import type { Preset, PresetChange } from '../../shared/orchestrator';
import { planPreset } from './plan';
import { revertPreset } from './revert';
import { presetSwitch } from './switch';

export function applyPreset(preset: Preset): readonly PresetChange[] {
	const { changes, missing } = planPreset(preset);
	if (missing.length > 0)
		throw new Error(`This preset cannot be turned on. Not installed or not configured: ${missing.join(', ')}.`);
	const done: PresetChange[] = [];
	try {
		for (const change of changes) {
			presetSwitch(change.id)?.set(change.to);
			done.push(change);
		}
	} catch (error) {
		revertPreset(done);
		throw error;
	}
	return changes;
}
