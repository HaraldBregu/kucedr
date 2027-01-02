import React, { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Search, Star } from '@kucedr/icons';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ModelEffort } from '@/components/model-effort';
import { SettingsField } from '@pages/settings/components';
import { getProviderCatalogItem } from '@pages/start/setupConstants';
import { cn } from '@/lib/utils';
import type { ModelReasoningEffort } from '@shared/agent_types';
import { VALUE_SEPARATOR } from '@/lib/separator';
import { useFavorites } from '@/hooks/favorites';

export interface ModelProviderGroup {
	readonly id: string;
	readonly name?: string;
	readonly discoveryLabel?: string;
	// Shown in place of the catalog provider's icon, for groups that are not catalog providers.
	readonly icon?: string;
	readonly iconDark?: string;
	// What the group offers, such as a model or a harness. Groups of more than one kind are kept apart by a switch that carries these names.
	readonly kind?: string;
	readonly models: readonly { readonly id: string; readonly name: string; readonly discovered?: boolean }[];
}

export function llmProviderGroups(): readonly ModelProviderGroup[] {
	return providerIdsFor('llm').map((id) => ({ id, models: providerModels(id, 'llm') }));
}

export function resolveStoredModelProvider(
	providerGroups: readonly ModelProviderGroup[],
	storedProviderId: string | null | undefined,
	storedModelId: string | null | undefined
): { providerId: string; modelId: string } {
	const group = providerGroups.find((item) => item.id === storedProviderId) ?? providerGroups[0];
	const model = group?.models.find((item) => item.id === storedModelId) ?? group?.models[0];
	return {
		providerId: group?.id ?? '',
		modelId: model?.id ?? '',
	};
}

export function toModelProviderGroups(
	groups: readonly {
		readonly provider: { readonly id: string; readonly name: string; readonly discoveryLabel?: string };
		readonly models: readonly { readonly id: string; readonly name: string; readonly discovered?: boolean }[];
	}[]
): readonly ModelProviderGroup[] {
	return groups.map((group) => ({
		id: group.provider.id,
		name: group.provider.name,
		discoveryLabel: group.provider.discoveryLabel,
		models: group.models,
	}));
}


function providerName(group: ModelProviderGroup): string {
	return group.name ?? getProviderCatalogItem(group.id).name;
}

function modelName(model: { id: string; name: string }): string {
	return model.name || model.id;
}

function ProviderIcon({ group }: { readonly group: ModelProviderGroup }): React.JSX.Element | null {
	const provider = getProviderCatalogItem(group.id);
	const light = group.icon ?? provider.iconLightUrl ?? provider.iconDarkUrl;
	const dark = group.iconDark ?? group.icon ?? provider.iconDarkUrl ?? provider.iconLightUrl;
	if (!light || !dark) return null;
	return (
		<span className="size-4 shrink-0">
			<img src={light} alt="" className="size-full object-contain dark:hidden" />
			<img src={dark} alt="" className="hidden size-full object-contain dark:block" />
		</span>
	);
}

interface ModelProviderSelectLabels {
	readonly label?: string;
	readonly placeholder?: string;
	// Shown on the button in place of the selected model's name.
	readonly selected?: string;
	readonly description?: ReactNode;
}

interface ModelProviderSelectProps {
	readonly idPrefix: string;
	readonly providerGroups: readonly ModelProviderGroup[];
	readonly providerId: string;
	readonly modelId: string;
	readonly onChange: (nextProviderId: string, nextModelId: string) => void;
	readonly onOpen?: () => void;
	readonly disabled?: boolean;
	readonly inline?: boolean;
	readonly compactPopover?: boolean;
	readonly align?: 'start' | 'end';
	readonly buttonClassName?: string;
	readonly showFieldLabel?: boolean;
	readonly labels?: ModelProviderSelectLabels;
	readonly effortLevels?: readonly ModelReasoningEffort[];
	readonly effort?: ModelReasoningEffort;
	readonly defaultEffort?: ModelReasoningEffort;
	readonly onEffortChange?: (effort?: ModelReasoningEffort) => void;
}

export function ModelProviderSelect({
	idPrefix,
	providerGroups,
	providerId,
	modelId,
	onChange,
	onOpen,
	disabled = false,
	inline = false,
	compactPopover = false,
	align = 'start',
	buttonClassName,
	showFieldLabel = true,
	labels,
	effortLevels = [],
	effort,
	defaultEffort,
	onEffortChange,
}: ModelProviderSelectProps): React.JSX.Element {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);
	const [modelSearch, setModelSearch] = useState('');
	const [kind, setKind] = useState<string>();
	const { favorites, reload, toggle } = useFavorites();
	const selectedGroup = providerGroups.find((group) => group.id === providerId);
	const selectedModel = selectedGroup?.models.find((model) => model.id === modelId);
	const accessibleLabel = labels?.label ?? t('settings.modelServices.model');
	const buttonLabel = labels?.selected
		? labels.selected
		: selectedModel
		? compactPopover
			? modelName(selectedModel).replace(/^[^:]+:\s+/, '').replace(/\s+high$/i, '')
			: modelName(selectedModel)
		: (labels?.placeholder ?? t('settings.modelServices.modelPlaceholder'));
	const kinds = [...new Set(providerGroups.flatMap((group) => (group.models.length > 0 && group.kind) || []))];
	const activeKind = kinds.find((item) => item === kind) ?? kinds[0];
	const normalizedModelSearch = modelSearch.trim().toLocaleLowerCase();
	const matchingModels = providerGroups.flatMap((group) =>
		(kinds.length > 1 && group.kind !== activeKind ? [] : group.models)
			.filter((model) => {
				if (!normalizedModelSearch) return true;
				return [model.id, model.name, providerName(group)].some((value) =>
					value.toLocaleLowerCase().includes(normalizedModelSearch)
				);
			})
			.map((model) => ({ group, model, value: `${group.id}${VALUE_SEPARATOR}${model.id}` }))
	);
	const starred = matchingModels.filter((item) => favorites.includes(item.value));
	const row = ({ group, model, value }: (typeof matchingModels)[number]): React.JSX.Element => {
		const favorite = favorites.includes(value);
		return (
			<div className="group flex items-center rounded-lg [contain-intrinsic-size:auto_3rem] [content-visibility:auto] hover:bg-accent/60 has-[[aria-checked=true]]:bg-accent has-[[aria-checked=true]]:text-accent-foreground">
				<button
					type="button"
					role="menuitemradio"
					aria-checked={group.id === providerId && model.id === modelId}
					title={modelName(model)}
					onClick={() => {
						onChange(group.id, model.id);
						if (!onEffortChange) {
							setOpen(false);
							setModelSearch('');
						}
					}}
					className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-1.5 pl-3 text-left outline-none focus-visible:bg-accent"
				>
					<span className="flex size-5 shrink-0 items-center justify-center">
						<ProviderIcon group={group} />
					</span>
					<span className="min-w-0 flex-1">
						<span className="block truncate text-sm font-medium capitalize">{modelName(model)}</span>
						<span className="block truncate text-xs text-muted-foreground">{providerName(group)}</span>
					</span>
				</button>
				<button
					type="button"
					aria-pressed={favorite}
					aria-label={
						favorite
							? t('settings.modelServices.favoriteRemove', 'Remove from favorites')
							: t('settings.modelServices.favoriteAdd', 'Add to favorites')
					}
					onClick={() => toggle(value)}
					className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:bg-accent"
				>
					<Star
						className={cn(
							'size-4',
							favorite
								? 'fill-amber-400 text-amber-400'
								: 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100'
						)}
						aria-hidden="true"
					/>
				</button>
			</div>
		);
	};

	const select = (
		<Popover
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				if (next) {
					setKind(selectedGroup?.kind);
					reload();
					onOpen?.();
				}
				if (!next) setModelSearch('');
			}}
		>
			<PopoverTrigger asChild>
				<Button
					id={`${idPrefix}-model`}
					type="button"
					variant={compactPopover ? 'ghost' : 'outline'}
					size="sm"
					disabled={disabled || providerGroups.length === 0}
					aria-label={accessibleLabel}
					className={cn(
						'max-w-full justify-between text-xs data-[state=open]:bg-accent',
						compactPopover ? 'min-w-0' : 'min-w-40',
						!compactPopover && !inline && 'w-full',
						buttonClassName
					)}
				>
					{selectedGroup && <ProviderIcon group={selectedGroup} />}
					<span className={cn('min-w-0 truncate', selectedModel && 'capitalize')}>{buttonLabel}</span>
					{(effort ?? defaultEffort) && (
						<span className="shrink-0 text-muted-foreground first-letter:uppercase">
							{t(`settings.modelServices.effortOptions.${effort ?? defaultEffort}`, effort ?? defaultEffort ?? '')}
						</span>
					)}
					<ChevronDown className="ml-auto size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align={align}
				collisionPadding={idPrefix === 'home' ? { top: 60, right: 12, bottom: 12, left: 12 } : 12}
				className="flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-96 flex-col overflow-hidden rounded-xl p-0"
			>
				{kinds.length > 1 && (
					<ToggleGroup
						type="single"
						value={activeKind}
						aria-label={t('bots.type', 'Type')}
						className="m-2 mb-0 shrink-0 gap-0.5 rounded-lg bg-muted p-0.5"
						onValueChange={(next) => next && setKind(next)}
					>
						{kinds.map((kind) => (
							<ToggleGroupItem
								key={kind}
								value={kind}
								className="h-7 flex-1 rounded-md text-sm text-muted-foreground hover:text-foreground data-[pressed]:bg-background data-[pressed]:text-foreground data-[pressed]:shadow-sm"
							>
								{kind}
							</ToggleGroupItem>
						))}
					</ToggleGroup>
				)}
				<div className="flex shrink-0 items-center gap-2 border-b px-3">
					<Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					<Input
						autoFocus
						aria-label={t('settings.modelServices.searchModels')}
						className="h-11 flex-1 rounded-none border-0 bg-transparent px-0 text-sm shadow-none focus-visible:outline-none! focus-visible:ring-0 focus-visible:ring-offset-0 dark:bg-transparent"
						placeholder={t('settings.modelServices.searchModels')}
						value={modelSearch}
						onChange={(event) => setModelSearch(event.target.value)}
					/>
				</div>
				<div
					role="menu"
					aria-label={accessibleLabel}
					className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-2"
				>
					{starred.length > 0 && (
						<>
							<div role="presentation" className="flex items-center gap-1.5 px-3 pt-1 pb-1 text-xs text-muted-foreground">
								<Star className="size-3 fill-amber-400 text-amber-400" aria-hidden="true" />
								{t('settings.modelServices.favorites', 'Favorites')}
							</div>
							{starred.map((item) => (
								<React.Fragment key={item.value}>{row(item)}</React.Fragment>
							))}
							<div role="separator" className="my-2 border-t" />
						</>
					)}
					{matchingModels.map((item, index) => (
						<React.Fragment key={item.value}>
							{item.group.discoveryLabel && item.model.discovered && (!matchingModels[index - 1]?.model.discovered || matchingModels[index - 1]?.group.id !== item.group.id) && (
								<div role="presentation" className="px-3 pt-2 pb-1 text-xs text-muted-foreground">{item.group.discoveryLabel}</div>
							)}
							{row(item)}
						</React.Fragment>
					))}
					{matchingModels.length === 0 && (
						<p className="px-3 py-3 text-xs text-muted-foreground">
							{t('settings.modelServices.noMatchingModels')}
						</p>
					)}
				</div>
				{onEffortChange && <ModelEffort levels={effortLevels} effort={effort} onChange={onEffortChange} />}
			</PopoverContent>
		</Popover>
	);

	if (inline || !showFieldLabel) return select;

	return (
		<SettingsField
			id={`${idPrefix}-model`}
			label={labels?.label ?? t('settings.modelServices.model')}
			description={labels?.description}
		>
			{select}
		</SettingsField>
	);
}
