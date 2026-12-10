import type { Preset } from '../../shared/presets';
import { getCustomPresets } from './state';

export function allPresets(): readonly Preset[] {
	return getCustomPresets();
}
