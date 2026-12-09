import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { PresetChange } from '../../shared/orchestrator';
import { writeFileAtomic } from '../browser/write';
import { userDataLocation } from '../shared/user_data_location';

export interface ActivePreset {
	readonly id: string;
	readonly changes: readonly PresetChange[];
}

const file = path.join(userDataLocation(), 'settings', 'presets.json');

export function getActivePreset(): ActivePreset | undefined {
	try {
		const saved = JSON.parse(readFileSync(file, 'utf8')) as Partial<ActivePreset> | null;
		if (typeof saved?.id !== 'string' || !Array.isArray(saved.changes)) return undefined;
		return {
			id: saved.id,
			changes: saved.changes.filter(
				(change) =>
					typeof change?.id === 'string' &&
					typeof change.from === 'boolean' &&
					typeof change.to === 'boolean'
			),
		};
	} catch {
		return undefined;
	}
}

export function setActivePreset(active: ActivePreset | undefined): void {
	mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
	writeFileAtomic(file, JSON.stringify(active ?? null));
}
