import type { PresetInfo } from '../../shared/orchestrator';
import { applyPreset } from './apply';
import { PRESETS } from './builtin';
import { listPresets } from './list';
import { revertPreset } from './revert';
import { getActivePreset, setActivePreset } from './state';

export function setPreset(id: string, enabled: boolean): PresetInfo[] {
	if (typeof enabled !== 'boolean') throw new Error('Invalid preset setting.');
	const preset = PRESETS.find((entry) => entry.id === id);
	if (!preset) throw new Error('Unknown preset.');
	const active = getActivePreset();
	if (enabled && active && active.id !== id) throw new Error('Turn off the active preset first.');
	if (enabled && !active) setActivePreset({ id, changes: applyPreset(preset) });
	if (!enabled && active?.id === id) {
		revertPreset(active.changes);
		setActivePreset(undefined);
	}
	return listPresets();
}
