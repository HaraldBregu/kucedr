import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingCatalog, CodingSettings } from '@shared/coding_types';
import { ModelProviderSelect } from '@/components/model-provider-select';

// Model picker for a coding agent that runs through its SDK with a provider from Settings > Providers.
export function CodingModel({
	harness,
	name,
	empty,
}: {
	readonly harness: string;
	readonly name: string;
	readonly empty?: string;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [catalog, setCatalog] = useState<CodingCatalog | null>(null);
	const [settings, setSettings] = useState<CodingSettings | null>(null);
	useEffect(() => {
		void Promise.all([window.coder.listModels(harness), window.coder.getSettings(harness)]).then(
			([nextCatalog, nextSettings]) => {
				setCatalog(nextCatalog);
				setSettings(nextSettings);
			},
			() => setCatalog({ providers: [] })
		);
	}, [harness]);
	// ponytail: agents with their own accounts name models "Provider · Model"; that prefix is the group.
	const groups = new Map<string, { id: string; name: string; models: { id: string; name: string }[] }>();
	for (const provider of catalog?.providers ?? [])
		for (const model of provider.models) {
			const [heading, label] = model.name.includes(' · ') ? model.name.split(' · ', 2) : [provider.name, model.name];
			const id = model.name.includes(' · ') ? heading : provider.id;
			const entry = groups.get(id) ?? { id, name: heading, models: [] };
			groups.set(id, { ...entry, models: [...entry.models, { id: `${provider.id}/${model.id}`, name: label }] });
		}
	const value = settings?.modelId ? `${settings.providerId}/${settings.modelId}` : '';
	const group = [...groups.values()].find((item) => item.models.some((model) => model.id === value))?.id ?? '';
	if (catalog && groups.size === 0)
		return <span className="text-xs text-muted-foreground">{empty ?? t('settings.coding.noModels')}</span>;
	return (
		<ModelProviderSelect
			idPrefix={`coding-${harness}`}
			providerGroups={[...groups.values()]}
			providerId={group}
			modelId={value}
			onChange={(_group, next) => {
				const [providerId, ...rest] = next.split('/');
				void window.coder
					.getSettings(harness)
					.then((current) => window.coder.saveSettings({ ...current, providerId, modelId: rest.join('/') }))
					.then(setSettings);
			}}
			disabled={!settings}
			inline
			buttonClassName="w-56"
			labels={{ label: t('settings.coding.model', { name }), placeholder: t('settings.coding.chooseModel') }}
		/>
	);
}
