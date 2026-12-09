import type { Preset } from '../../shared/orchestrator';
import { PRESETS } from './builtin';
import { getCustomPresets } from './state';

export function allPresets(): readonly Preset[] {
	return [...PRESETS, ...getCustomPresets()];
}
