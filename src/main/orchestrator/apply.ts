import type { Preset, PresetChange } from '../../shared/orchestrator';
import { planPreset } from './plan';
import { revertPreset } from './revert';
import { presetSwitch } from './switch';

// Returns what was changed, which is all that turning the preset off has to put back.
export function applyPreset(preset: Preset): readonly PresetChange[] {
	const { changes, missing } = planPreset(preset);
	if (missing.length > 0)
		throw new Error(`This preset cannot be turned on. Not installed: ${missing.join(', ')}.`);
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
