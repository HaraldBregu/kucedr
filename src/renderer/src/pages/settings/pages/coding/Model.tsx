import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronsUpDown } from 'lucide-react';
import type { CodingCatalog, CodingSettings } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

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
	const [open, setOpen] = useState(false);
	// ponytail: agents with their own accounts name models "Provider · Model"; that prefix is the group.
	const groups = new Map<string, { value: string; label: string }[]>();
	for (const provider of catalog?.providers ?? [])
		for (const model of provider.models) {
			const [group, label] = model.name.includes(' · ') ? model.name.split(' · ', 2) : [provider.name, model.name];
			groups.set(group, [...(groups.get(group) ?? []), { value: `${provider.id}/${model.id}`, label }]);
		}
	const value = settings?.modelId ? `${settings.providerId}/${settings.modelId}` : null;
	const current = [...groups].flatMap(([group, models]) =>
		models.filter((model) => model.value === value).map((model) => `${group} · ${model.label}`)
	)[0];
	if (catalog && groups.size === 0)
		return <span className="text-xs text-muted-foreground">{empty ?? t('settings.coding.noModels')}</span>;
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					type="button"
					variant="outline"
					disabled={!settings}
					className="w-56 max-w-full justify-between text-xs font-normal"
					aria-label={t('settings.coding.model', { name })}
				>
					<span className="truncate">{current ?? t('settings.coding.chooseModel')}</span>
					<ChevronsUpDown aria-hidden="true" className="size-3.5 opacity-50" />
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-80 p-0">
				<Command>
					<CommandInput placeholder={t('settings.coding.searchModels')} />
					<CommandList>
						<CommandEmpty>{t('settings.coding.noModelMatches')}</CommandEmpty>
						{[...groups].map(([group, models]) => (
							<CommandGroup key={group} heading={group}>
								{models.map((model) => (
									<CommandItem
										key={model.value}
										value={model.value}
										keywords={[group, model.label]}
										onSelect={() => {
											setOpen(false);
											if (!settings) return;
											const [providerId, ...rest] = model.value.split('/');
											void window.coder
												.getSettings(harness)
												.then((current) =>
													window.coder.saveSettings({ ...current, providerId, modelId: rest.join('/') })
												)
												.then(setSettings);
										}}
									>
										<span className="truncate">{model.label}</span>
										{model.value === value ? <Check aria-hidden="true" className="ml-auto size-3.5" /> : null}
									</CommandItem>
								))}
							</CommandGroup>
						))}
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
