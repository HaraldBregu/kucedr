import type { Preset } from '../../shared/orchestrator';
import { allPresets } from './all';
import type { ActivePreset } from './state';

export function overlap(
	preset: Preset,
	active: readonly ActivePreset[]
): { readonly name: string; readonly switches: string[] } | undefined {
	const known = allPresets();
	for (const entry of active) {
		const taken = new Set([
			...entry.changes.map((change) => change.id),
			...Object.keys(known.find((other) => other.id === entry.id)?.switches ?? {}),
		]);
		const shared = Object.keys(preset.switches).filter((id) => taken.has(id));
		if (shared.length > 0)
			return { name: known.find((other) => other.id === entry.id)?.name ?? entry.id, switches: shared };
	}
	return undefined;
}
