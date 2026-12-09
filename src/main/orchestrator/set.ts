import type { PresetInfo } from '../../shared/orchestrator';
import { allPresets } from './all';
import { applyPreset } from './apply';
import { listPresets } from './list';
import { overlap } from './overlap';
import { revertPreset } from './revert';
import { getActivePresets, setActivePresets } from './state';

export function setPreset(id: string, enabled: boolean): PresetInfo[] {
	if (typeof enabled !== 'boolean') throw new Error('Invalid preset setting.');
	const preset = allPresets().find((entry) => entry.id === id);
	if (!preset) throw new Error('Unknown preset.');
	const active = getActivePresets();
	const current = active.find((entry) => entry.id === id);
	if (enabled && !current) {
		const clash = overlap(preset, active);
		if (clash)
			throw new Error(
				`Overlaps the active preset "${clash.name}" on: ${clash.switches.join(', ')}. Turn it off first.`
			);
		setActivePresets([...active, { id, changes: applyPreset(preset) }]);
	}
	if (!enabled && current) {
		revertPreset(current.changes);
		setActivePresets(active.filter((entry) => entry.id !== id));
	}
	return listPresets();
}
