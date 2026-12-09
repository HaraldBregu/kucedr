import type { PresetInfo } from '../../shared/orchestrator';
import { listPresets } from './list';
import { getActivePresets, getCustomPresets, setCustomPresets } from './state';

export function removePreset(id: string): PresetInfo[] {
	if (getActivePresets().some((entry) => entry.id === id))
		throw new Error('Turn the preset off before deleting it.');
	setCustomPresets(getCustomPresets().filter((preset) => preset.id !== id));
	return listPresets();
}
