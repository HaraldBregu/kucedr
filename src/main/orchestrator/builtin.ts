import type { Preset } from '../../shared/orchestrator';

export const PRESETS: readonly Preset[] = [
	{ id: 'private', switches: { personal: true, sites: true, keep: true, tabs: false } },
];
