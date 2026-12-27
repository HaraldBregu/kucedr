import React, { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Search } from 'lucide-react';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SettingsField } from '@pages/settings/components';
import { getProviderCatalogItem } from '@pages/start/setupConstants';
import { cn } from '@/lib/utils';
import type { ModelReasoningEffort } from '@shared/agent_types';
import { VALUE_SEPARATOR } from '@/lib/separator';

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
	// The group the switch opens on, on the side the selection is not on.
	readonly fallbackProviderId?: string;
	readonly onChange: (nextProviderId: string, nextModelId: string) => void;
	readonly onOpen?: () => void;
	readonly disabled?: boolean;
	readonly inline?: boolean;
	readonly compactPopover?: boolean;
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
	fallbackProviderId,
	onChange,
	onOpen,
	disabled = false,
	inline = false,
	compactPopover = false,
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
	const [activeProviderId, setActiveProviderId] = useState(providerId);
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
	const tabs = providerGroups.filter((group) => group.models.length > 0);
	const kinds = [...new Set(tabs.flatMap((group) => group.kind ?? []))];
	const activeKind = tabs.find((group) => group.id === activeProviderId)?.kind ?? kinds[0];
	const shownTabs = kinds.length > 1 ? tabs.filter((group) => group.kind === activeKind) : tabs;
	const normalizedModelSearch = modelSearch.trim().toLocaleLowerCase();
	const matchingModels = providerGroups.flatMap((group) =>
		(tabs.length > 1 && group.id !== activeProviderId ? [] : group.models)
			.filter((model) => {
				if (!normalizedModelSearch) return true;
				return [model.id, model.name, providerName(group)].some((value) =>
					value.toLocaleLowerCase().includes(normalizedModelSearch)
				);
			})
			.map((model) => ({ group, model }))
	);

	const select = (
		<Popover
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				if (next) {
					setActiveProviderId(providerId || tabs[0]?.id || '');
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
						<span className="shrink-0 text-muted-foreground capitalize">{effort ?? defaultEffort}</span>
					)}
					{!compactPopover && (
						<ChevronDown className="ml-auto size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
					)}
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align="start"
				collisionPadding={idPrefix === 'home' ? { top: 60, right: 12, bottom: 12, left: 12 } : 12}
				className="flex max-h-[min(26rem,var(--radix-popover-content-available-height))] w-96 max-w-[calc(100vw-2rem)] flex-col gap-1 overflow-hidden rounded-xl p-2 data-[side=top]:flex-col-reverse"
			>
				{kinds.length > 1 && (
					<ToggleGroup
						type="single"
						value={activeKind}
						aria-label={t('bots.type', 'Type')}
						className="w-full shrink-0 gap-0.5 rounded-lg bg-muted p-0.5"
						onValueChange={(kind) => {
							const of = tabs.filter((group) => group.kind === kind);
							if (of.length) setActiveProviderId((of.find((group) => group.id === providerId) ?? of.find((group) => group.id === fallbackProviderId) ?? of[0]).id);
						}}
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
				{(tabs.length > 1 || kinds.length > 1) && (
					<div
						className="flex shrink-0 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
						aria-label={kinds.length > 1 ? activeKind : t('settings.providers.title', 'Providers')}
					>
						{shownTabs.map((group) => {
							const active = activeProviderId === group.id;
							const icon = <ProviderIcon group={group} />;
							return (
								<Tooltip key={group.id}>
									<TooltipTrigger
										type="button"
										aria-label={providerName(group)}
										aria-pressed={active}
										onClick={() => setActiveProviderId(group.id)}
										className="flex h-9 min-w-9 shrink-0 items-center justify-center gap-2 rounded-lg px-2.5 text-muted-foreground outline-none hover:bg-accent/60 hover:text-foreground focus-visible:bg-accent aria-pressed:bg-accent aria-pressed:text-foreground"
									>
										{icon ?? (!active && <span className="text-xs font-medium">{providerName(group).slice(0, 2).toUpperCase()}</span>)}
										{active && <span className="whitespace-nowrap text-sm font-medium">{providerName(group)}</span>}
									</TooltipTrigger>
									<TooltipContent side="bottom">{providerName(group)}</TooltipContent>
								</Tooltip>
							);
						})}
					</div>
				)}
				<div className="shrink-0">
					<div className="relative">
						<Search
							className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground"
							aria-hidden="true"
						/>
						<Input
							aria-label={t('settings.modelServices.searchModels')}
							className="h-10 rounded-none border-0 bg-transparent pl-9 text-sm shadow-none focus-visible:outline-none! focus-visible:ring-0 focus-visible:ring-offset-0 dark:bg-transparent"
							placeholder={t('settings.modelServices.searchModels')}
							value={modelSearch}
							onChange={(event) => setModelSearch(event.target.value)}
						/>
					</div>
					{onEffortChange && (
						<div className="flex shrink-0 items-center gap-3 px-1 pt-1 pb-2">
							<div className="relative flex h-8 min-w-0 flex-1 items-center rounded-full bg-muted px-3">
								<div
									className="pointer-events-none absolute inset-x-[26px] flex items-center justify-between"
									aria-hidden="true"
								>
									{Array.from({ length: Math.max(2, effortLevels.length + 1) }, (_, index) => (
										<span key={index} className="size-1 rounded-full bg-muted-foreground/60" />
									))}
								</div>
								<input
									type="range"
									aria-label={t('settings.modelServices.effort', 'Reasoning effort')}
									aria-valuetext={effort ?? defaultEffort ?? t('settings.modelServices.effortAutomatic', 'Automatic')}
									min={0}
									max={Math.max(1, effortLevels.length)}
									disabled={effortLevels.length === 0}
									step={1}
									value={effort ? Math.max(0, effortLevels.indexOf(effort) + 1) : 0}
									onChange={(event) => onEffortChange(effortLevels[Number(event.target.value) - 1])}
									className="relative h-8 w-full cursor-pointer appearance-none bg-transparent focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 [&::-webkit-slider-thumb]:size-7 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-foreground [&::-webkit-slider-thumb]:shadow-sm focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-ring focus-visible:[&::-webkit-slider-thumb]:ring-offset-2"
								/>
							</div>
							<span
								title={effortLevels.length ? undefined : t('settings.modelServices.effortUnavailable', 'Effort unavailable for this model')}
								className="w-16 shrink-0 truncate text-xs font-medium capitalize text-foreground"
							>
								{effortLevels.length ? (effort ?? defaultEffort ?? t('settings.modelServices.effortAutomatic', 'Automatic')) : t('settings.modelServices.effortUnavailable', 'Effort unavailable for this model')}
							</span>
						</div>
					)}
				</div>
				<div
					role="menu"
					aria-label={accessibleLabel}
					className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto"
				>
					{matchingModels.map(({ group, model }, index) => {
						const value = `${group.id}${VALUE_SEPARATOR}${model.id}`;
						const isSelected = group.id === providerId && model.id === modelId;
						return (
							<React.Fragment key={value}>
							{group.discoveryLabel && model.discovered && (!matchingModels[index - 1]?.model.discovered || matchingModels[index - 1]?.group.id !== group.id) && (
								<div role="presentation" className="px-3 pt-2 pb-1 text-xs text-muted-foreground">{group.discoveryLabel}</div>
							)}
							<button
								type="button"
								role="menuitemradio"
								aria-checked={isSelected}
								title={modelName(model)}
								onClick={() => {
									onChange(group.id, model.id);
									if (!onEffortChange) {
										setOpen(false);
										setModelSearch('');
									}
								}}
								className="flex w-full min-w-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm outline-none hover:bg-accent/60 focus-visible:bg-accent aria-checked:bg-accent aria-checked:text-accent-foreground"
							>
								<span className="min-w-0 flex-1 truncate capitalize">{modelName(model)}</span>
								<Check
									className={cn('size-4 shrink-0', isSelected ? 'opacity-100' : 'opacity-0')}
									aria-hidden="true"
								/>
							</button>
							</React.Fragment>
						);
					})}
					{matchingModels.length === 0 && (
						<p className="px-3 py-3 text-xs text-muted-foreground">
							{t('settings.modelServices.noMatchingModels')}
						</p>
					)}
				</div>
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
