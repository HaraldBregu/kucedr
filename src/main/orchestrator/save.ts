import { randomUUID } from 'node:crypto';
import type { PresetInfo } from '../../shared/orchestrator';
import { listPresets } from './list';
import { presetSwitch } from './switch';
import { getCustomPresets, setCustomPresets } from './state';

export const PRESET_NAME_MAX = 60;

export function savePreset(name: string, switches: Record<string, boolean>): PresetInfo[] {
	const trimmed = typeof name === 'string' ? name.trim() : '';
	if (!trimmed || trimmed.length > PRESET_NAME_MAX) throw new Error('Invalid preset name.');
	if (!switches || typeof switches !== 'object' || Array.isArray(switches))
		throw new Error('Invalid preset switches.');
	const entries = Object.entries(switches);
	if (entries.length === 0) throw new Error('Choose at least one setting.');
	for (const [id, on] of entries) {
		if (typeof on !== 'boolean' || presetSwitch(id)?.get() === undefined)
			throw new Error(`Unknown setting: ${id}.`);
	}
	setCustomPresets([
		...getCustomPresets(),
		{ id: `custom-${randomUUID()}`, name: trimmed, switches: Object.fromEntries(entries) },
	]);
	return listPresets();
}
