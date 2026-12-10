import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Preset } from '../../shared/presets';

/** Reads `presets/<id>/manifest.json`: a title, an optional description and the settings it switches. */
export function readPreset(directory: string): Omit<Preset, 'id'> {
	const id = path.basename(directory);
	const value: unknown = JSON.parse(readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
	const preset = (value ?? {}) as Record<string, unknown>;
	const settings = preset.settings as Record<string, unknown> | undefined;
	if (
		preset.id !== id ||
		typeof preset.title !== 'string' ||
		!preset.title.trim() ||
		(preset.description !== undefined && typeof preset.description !== 'string') ||
		!settings ||
		typeof settings !== 'object' ||
		Array.isArray(settings) ||
		Object.keys(settings).length === 0 ||
		!Object.values(settings).every(
			(value) => typeof value === 'boolean' || (typeof value === 'string' && value !== '')
		)
	)
		throw new Error(`presets/${id}: invalid manifest`);
	return {
		name: preset.title,
		description: preset.description as string | undefined,
		switches: settings as Record<string, boolean | string>,
	};
}
