import path from 'node:path';
import type Store from 'electron-store';
import { openStore } from '../shared/open_store';
import {
	isCodingSettings,
	type CodingSettings,
	type CoderHarness,
} from '../../shared/coding_types';
import { isCoderLayout, type CoderLayout } from '../../shared/coder_layout';
import { userDataLocation } from '../shared/user_data_location';
import { codingDefaults } from './defaults';

type StoredSettings = Partial<CodingSettings> & {
	profiles?: Partial<Record<CoderHarness, CodingSettings>>;
	layout?: CoderLayout;
};

export class CodingStore {
	private readonly store: Store<StoredSettings>;
	constructor(
		directory = path.join(userDataLocation(), 'coder'),
		private readonly defaults: (runtime?: CoderHarness) => CodingSettings = codingDefaults
	) {
		this.store = openStore<StoredSettings>({
			name: 'settings',
			cwd: directory,
			accessPropertiesByDotNotation: false,
		});
	}
	get(runtime?: CoderHarness): CodingSettings {
		const stored = this.store.store;
		const selected = runtime ?? (isCodingSettings(stored) ? stored.runtime : this.defaults().runtime);
		const candidate =
			stored.profiles?.[selected] ?? (stored.runtime === selected ? stored : undefined);
		return isCodingSettings(candidate)
			? {
					runtime: selected,
					providerId: candidate.providerId,
					modelId: candidate.modelId,
					thinkingLevel: candidate.thinkingLevel,
					toolMode: candidate.toolMode,
					...(candidate.workingDirectory ? { workingDirectory: candidate.workingDirectory } : {}),
				}
			: { ...this.defaults(selected), runtime: selected };
	}
	set(settings: CodingSettings): CodingSettings {
		if (!isCodingSettings(settings)) throw new Error('Invalid Coder settings.');
		const normalized: CodingSettings = {
			runtime: settings.runtime,
			providerId: settings.providerId,
			modelId: settings.modelId.trim(),
			thinkingLevel: settings.thinkingLevel,
			toolMode: settings.toolMode,
			...(settings.workingDirectory?.trim()
				? { workingDirectory: path.resolve(settings.workingDirectory.trim()) }
				: {}),
		};
		if (settings.workingDirectory?.trim() && !path.isAbsolute(settings.workingDirectory.trim()))
			throw new Error('Working directory must be absolute.');
		const stored = this.store.store;
		this.store.store = {
			...normalized,
			...(stored.layout ? { layout: stored.layout } : {}),
			profiles: {
				...stored.profiles,
				...(isCodingSettings(stored) ? { [stored.runtime]: this.get(stored.runtime) } : {}),
				[normalized.runtime]: normalized,
			},
		};
		return normalized;
	}
	getLayout(): CoderLayout | null {
		const layout = this.store.get('layout');
		return isCoderLayout(layout) ? layout : null;
	}
	setLayout(layout: CoderLayout): CoderLayout {
		if (!isCoderLayout(layout)) throw new Error('Invalid Coder layout.');
		this.store.set('layout', layout);
		return layout;
	}
	getLegacyWorkingDirectory(): string | undefined {
		return this.get().workingDirectory;
	}
}
