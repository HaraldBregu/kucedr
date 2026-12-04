import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingCatalog, CodingSettings } from '@shared/coding_types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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
			}
		);
	}, [harness]);
	const options = (catalog?.providers ?? []).flatMap((provider) =>
		provider.models.map((model) => ({ value: `${provider.id}/${model.id}`, label: `${provider.name} · ${model.name}` }))
	);
	const value = settings?.modelId ? `${settings.providerId}/${settings.modelId}` : null;
	if (catalog && options.length === 0)
		return <span className="text-xs text-muted-foreground">{empty ?? t('settings.coding.noModels')}</span>;
	return (
		<Select
			value={value}
			disabled={!settings}
			onValueChange={(next) => {
				if (!next || !settings) return;
				const [providerId, ...rest] = next.split('/');
				void window.coder
					.saveSettings({ ...settings, providerId, modelId: rest.join('/') })
					.then(setSettings);
			}}
		>
			<SelectTrigger className="w-56 max-w-full text-xs" aria-label={t('settings.coding.model', { name })}>
				<SelectValue placeholder={t('settings.coding.chooseModel')}>
					{options.find((option) => option.value === value)?.label}
				</SelectValue>
			</SelectTrigger>
			<SelectContent>
				{options.map((option) => (
					<SelectItem key={option.value} value={option.value}>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
