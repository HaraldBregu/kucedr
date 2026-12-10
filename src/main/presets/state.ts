import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Preset, PresetChange, PresetValue } from '../../shared/presets';
import { writeFileAtomic } from '../browser/write';
import { userDataLocation } from '../shared/user_data_location';

export interface ActivePreset {
	readonly id: string;
	readonly changes: readonly PresetChange[];
}

interface Saved {
	readonly active: readonly ActivePreset[];
	readonly custom: readonly Preset[];
}

const file = path.join(userDataLocation(), 'settings', 'presets.json');

function isValue(value: unknown): value is PresetValue {
	return value === null || typeof value === 'boolean' || typeof value === 'string';
}

function validActive(value: unknown): ActivePreset | undefined {
	const saved = value as Partial<ActivePreset> | null;
	if (typeof saved?.id !== 'string' || !Array.isArray(saved.changes)) return undefined;
	return {
		id: saved.id,
		changes: saved.changes.filter(
			(change) =>
				typeof change?.id === 'string' && isValue(change.from) && isValue(change.to)
		),
	};
}

function validCustom(value: unknown): Preset | undefined {
	const saved = value as Partial<Preset> | null;
	if (typeof saved?.id !== 'string' || typeof saved.name !== 'string') return undefined;
	if (!saved.switches || typeof saved.switches !== 'object') return undefined;
	const entries = Object.entries(saved.switches).filter(([, on]) => typeof on === 'boolean');
	return { id: saved.id, name: saved.name, switches: Object.fromEntries(entries) };
}

function read(): Saved {
	try {
		const saved = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown> | null;
		if (!saved) return { active: [], custom: [] };
		const legacy = validActive(saved);
		const active = Array.isArray(saved.active) ? saved.active : legacy ? [legacy] : [];
		const custom = Array.isArray(saved.custom) ? saved.custom : [];
		return {
			active: active.map(validActive).filter((entry) => entry !== undefined),
			custom: custom.map(validCustom).filter((entry) => entry !== undefined),
		};
	} catch {
		return { active: [], custom: [] };
	}
}

function write(next: Saved): void {
	mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
	writeFileAtomic(file, JSON.stringify(next));
}

export function getActivePresets(): readonly ActivePreset[] {
	return read().active;
}

export function setActivePresets(active: readonly ActivePreset[]): void {
	write({ ...read(), active });
}

export function getCustomPresets(): readonly Preset[] {
	return read().custom;
}

export function setCustomPresets(custom: readonly Preset[]): void {
	write({ ...read(), custom });
}
