import type { PresetChange } from '../../shared/orchestrator';
import { presetSwitch } from './switch';

export function revertPreset(changes: readonly PresetChange[]): void {
	for (const { id, from } of changes) presetSwitch(id)?.set(from);
}
