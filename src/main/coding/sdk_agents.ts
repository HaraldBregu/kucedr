import type { CodingSdk } from './host/protocol';

// Coding agents Kucedr runs through their SDK. "model" agents use a provider and key from
// Settings > Providers; "key" agents need their vendor's own key, saved in Settings > Coding.
export const SDK_AGENTS: readonly {
	readonly id: CodingSdk;
	readonly name: string;
	readonly setup: 'model' | 'key';
	readonly providers?: readonly string[];
}[] = [
	{ id: 'pi', name: 'Pi', setup: 'model' },
	{ id: 'cline', name: 'Cline', setup: 'model' },
];
