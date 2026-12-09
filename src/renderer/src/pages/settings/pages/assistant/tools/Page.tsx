import { SettingsItemMedia } from '../../../components/item-media';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
	AlertTriangle,
	Image as ImageIcon,
	Music2,
	Search as SearchIcon,
	Sparkles,
	Video,
} from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../../components';
import { firstErrorMessage } from '../../../components/model-configuration-state';
import type { CatalogWebSearch } from '../../../../../../../shared/provider_types';
import type { SearchEngineId, SearchSettings } from '../../../../../../../shared/search_types';
import type {
	AgentToolConfiguration,
	AgentToolProfile,
	AgentToolProfileId,
	AgentToolReference,
} from '../../../../../../../shared/agent_tools';
import { isAgentToolAllowedForProfile } from '../../../../../../../shared/agent_tools';
import { isAgentToolConfigurable } from '../../../../../../../shared/agent_tools';
import { ToolPermissionControl } from './Permission';
import { ORDERED_AGENT_TOOL_GROUPS } from './groups';

const ToolsPage: React.FC<{ profile?: AgentToolProfileId }> = ({ profile = 'chat' }) => {
	const { t } = useTranslation();
	const [searchSettings, setSearchSettings] = useState<SearchSettings | null>(null);
	const [searchServices, setSearchServices] = useState<CatalogWebSearch[]>([]);
	const [searchEngineError, setSearchEngineError] = useState<string | null>(null);
	const [searchSavingEngineId, setSearchSavingEngineId] = useState<SearchEngineId | null>(null);
	const [toolProfile, setToolProfile] = useState<AgentToolProfile | null>(null);
	const [fileToolsSaving, setFileToolsSaving] = useState(false);
	const [fileToolsError, setFileToolsError] = useState<string | null>(null);
	const selectedSearchEngine = searchServices.find(
		(service) => `${service.provider.id}/${service.id}` === searchSettings?.engineId
	);
	const selectedSearchEngineDescription = selectedSearchEngine
		? selectedSearchEngine.description ?? selectedSearchEngine.provider.name
		: t('settings.searchEngine.defaultDescription');
	const [query, setQuery] = useState('');
	const needle = query.trim().toLowerCase();
	const matches = (...texts: string[]): boolean =>
		!needle || texts.some((text) => text.toLowerCase().includes(needle));
	const filteredToolGroups = ORDERED_AGENT_TOOL_GROUPS.map((group) => ({
		...group,
		tools: group.tools.filter(
			([name, id, description]) =>
				isAgentToolAllowedForProfile(profile, { kind: 'builtin', id }) &&
				matches(name, id, description)
		),
	}));
	const showSearchWeb = matches('Search web', 'search_web', selectedSearchEngineDescription);
	const mediaRows = [
		['create_image', 'imageAssistantName', 'imageModelDescription'],
		['create_sound', 'musicCreatorName', 'musicModelDescription'],
		['create_video', 'videoCreatorName', 'videoModelDescription'],
	]
		.filter(([id, name, description]) =>
			matches(id, t(`settings.modelServices.${name}`), t(`settings.modelServices.${description}`))
		)
		.map(([id]) => id);
	const modelTools = Object.entries(toolProfile?.tools ?? {}).filter(
		([id]) =>
			id.startsWith('mdl__') &&
			isAgentToolAllowedForProfile(profile, { kind: 'builtin', id }) &&
			matches(id)
	);
	const visibleGroups = filteredToolGroups.filter(
		(group) =>
			group.titleKey !== 'media' &&
			(group.tools.length > 0 || (group.titleKey === 'web' && showSearchWeb))
	);
	const showMedia = profile !== 'tasks' && (mediaRows.length > 0 || modelTools.length > 0);

	useEffect(() => {
		if (profile !== 'chat') return;
		let mounted = true;
		void Promise.all([window.search.getSettings(), window.services.list()]).then(
			([next, services]) => {
				if (!mounted) return;
				setSearchSettings(next);
				setSearchServices(services.filter((service) => service.type === 'SEARCH_ENGINE'));
				setSearchEngineError(null);
			},
			(error) => {
				if (!mounted) return;
				setSearchEngineError(firstErrorMessage(error, t('settings.searchEngine.errors.load')));
			}
		);
		return () => {
			mounted = false;
		};
	}, [profile, t]);

	useEffect(() => {
		void window.agent.getToolProfile(profile).then(setToolProfile, (error) => {
			setFileToolsError(firstErrorMessage(error, t('settings.modelServices.loadError')));
		});
	}, [profile, t]);

	const handleSearchEngineChange = (value: SearchEngineId | null): void => {
		if (!value) return;
		setSearchSavingEngineId(value);
		setSearchEngineError(null);
		void window.search
			.selectEngine(value)
			.then(
				(next) => {
					setSearchSettings(next);
				},
				(error) => {
					setSearchEngineError(firstErrorMessage(error, t('settings.searchEngine.errors.select')));
				}
			)
			.finally(() => {
				setSearchSavingEngineId(null);
			});
	};

	const updateProfileTool = (tool: AgentToolReference, settings: AgentToolConfiguration): void => {
		if (!toolProfile || fileToolsSaving) return;
		setFileToolsSaving(true);
		setFileToolsError(null);
		void window.agent
			.setToolProfileTool(profile, tool, settings)
			.then(
				(next) =>
					setToolProfile((current) => ({ ...next, tools: { ...current?.tools, ...next.tools } })),
				(error) => {
					setFileToolsError(firstErrorMessage(error, t('settings.modelServices.saveError')));
				}
			)
			.finally(() => setFileToolsSaving(false));
	};

	const handleFileToolsPermissionChange = (
		toolId: string,
		settings: AgentToolConfiguration
	): void => {
		updateProfileTool({ kind: 'builtin', id: toolId }, settings);
	};
	const timed = (
		toolId: string
	): { expiresAt?: string; workspace?: string; onAllowFor: (expiresAt: string) => void } => ({
		expiresAt: toolProfile?.tools?.[toolId]?.expiresAt,
		workspace: toolProfile?.tools?.[toolId]?.workspace,
		onAllowFor: (expiresAt) =>
			handleFileToolsPermissionChange(toolId, { permission: 'allow', expiresAt }),
	});

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.modelServices.tools')}
				description={t('settings.modelServices.toolsDescription')}
			/>
			<div className="relative">
				<SearchIcon
					aria-hidden="true"
					className="pointer-events-none absolute left-2.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<Input
					type="search"
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					placeholder={t('settings.modelServices.agentTools.searchPlaceholder')}
					aria-label={t('settings.modelServices.agentTools.searchPlaceholder')}
					className="h-8 pl-8"
				/>
			</div>
			{!showMedia && visibleGroups.length === 0 && (
				<SettingsNotice>{t('settings.modelServices.noToolsFound')}</SettingsNotice>
			)}
			{(showMedia || visibleGroups.length > 0) && (
				<SettingsPanel>
					{showSearchWeb && (
						<Collapsible className="min-w-0 max-w-full overflow-hidden border-b border-border/60">
							<div className="flex w-full items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40">
								<CollapsibleTrigger className="flex min-w-0 flex-1 items-center gap-3 text-left">
									<SettingsItemMedia small>
										<SearchIcon className="size-5" aria-hidden="true" />
									</SettingsItemMedia>
									<div className="min-w-0 flex-1">
								<div className="truncate text-13 font-medium leading-4 text-foreground">
											Search web
										</div>
										<p className="mt-0.5 truncate text-xs leading-4 text-muted-foreground">
											{selectedSearchEngineDescription}
										</p>
									</div>
								</CollapsibleTrigger>
								<ToolPermissionControl
									name="Search web"
									value={toolProfile?.tools?.search_web?.permission ?? 'allow'}
									disabled={!toolProfile || fileToolsSaving}
									onChange={(permission) =>
										handleFileToolsPermissionChange('search_web', { permission })
									}
									{...timed('search_web')}
								/>
							</div>
							{profile === 'chat' && (
								<CollapsibleContent>
									<div className="border-t border-border/60">
										<SettingsRow
											title={t('settings.searchEngine.defaultTitle')}
											description={t('settings.searchEngine.defaultDescription')}
											actions={
												<Select
													value={searchSettings?.engineId ?? null}
													onValueChange={handleSearchEngineChange}
													disabled={!searchSettings || searchSavingEngineId !== null}
												>
													<SelectTrigger
														className="w-40 max-w-full text-xs [&_svg]:size-3"
														aria-label="Search web"
													>
														<SelectValue
															placeholder={t('settings.searchEngine.defaultTitle')}
														>
																	{selectedSearchEngine ? `${selectedSearchEngine.provider.name} - ${selectedSearchEngine.name}` : undefined}
														</SelectValue>
													</SelectTrigger>
													<SelectContent>
																{searchServices.map((service) => (
															<SelectItem
																		key={`${service.provider.id}/${service.id}`}
																		value={`${service.provider.id}/${service.id}`}
																		disabled={!searchSettings?.configured[`${service.provider.id}/${service.id}`]}
															>
																		{service.provider.name} - {service.name}
															</SelectItem>
														))}
													</SelectContent>
												</Select>
											}
										/>
									</div>
									{searchEngineError && (
										<SettingsNotice
											variant="destructive"
											icon={AlertTriangle}
											className="mx-3 mt-3"
										>
											{searchEngineError}
										</SettingsNotice>
									)}
								</CollapsibleContent>
							)}
						</Collapsible>
					)}
					{visibleGroups.flatMap((group) =>
						group.tools.map(([name, id, description]) => {
							const Icon = group.icon;
						const settings = toolProfile?.tools?.[id] ?? { permission: 'allow' };
						return (
							<SettingsRow
								key={id}
								title={name}
								smallMedia
								media={
									<Icon
										className="size-5 shrink-0 text-muted-foreground"
										aria-hidden="true"
									/>
								}
								description={description}
								actions={
									isAgentToolConfigurable({ kind: 'builtin', id }) ? (
										<ToolPermissionControl
											name={name}
											value={settings.permission}
											disabled={!toolProfile || fileToolsSaving}
											onChange={(permission) =>
												handleFileToolsPermissionChange(id, { permission })
											}
											{...timed(id)}
										/>
									) : undefined
								}
							/>
						);
						})
					)}
					{showMedia && (
						<>
				{mediaRows.includes('create_image') && (
					<SettingsRow
						title={t('settings.modelServices.imageAssistantName')}
						description={t('settings.modelServices.imageModelDescription')}
						smallMedia
						media={<ImageIcon className="size-5 shrink-0 text-muted-foreground" />}
						actions={
							<ToolPermissionControl
								name={t('settings.modelServices.imageAssistantName')}
								value={toolProfile?.tools?.create_image?.permission ?? 'allow'}
								disabled={!toolProfile || fileToolsSaving}
								onChange={(permission) =>
									handleFileToolsPermissionChange('create_image', { permission })
								}
								{...timed('create_image')}
							/>
						}
					/>
				)}

				{mediaRows.includes('create_sound') && (
					<SettingsRow
						title={t('settings.modelServices.musicCreatorName')}
						description={t('settings.modelServices.musicModelDescription')}
						smallMedia
						media={<Music2 className="size-5 shrink-0 text-muted-foreground" />}
						actions={
							<ToolPermissionControl
								name={t('settings.modelServices.musicCreatorName')}
								value={toolProfile?.tools?.create_sound?.permission ?? 'allow'}
								disabled={!toolProfile || fileToolsSaving}
								onChange={(permission) =>
									handleFileToolsPermissionChange('create_sound', { permission })
								}
								{...timed('create_sound')}
							/>
						}
					/>
				)}

				{mediaRows.includes('create_video') && (
					<SettingsRow
						title={t('settings.modelServices.videoCreatorName')}
						description={t('settings.modelServices.videoModelDescription')}
						smallMedia
						media={<Video className="size-5 shrink-0 text-muted-foreground" />}
						actions={
							<ToolPermissionControl
								name={t('settings.modelServices.videoCreatorName')}
								value={toolProfile?.tools?.create_video?.permission ?? 'allow'}
								disabled={!toolProfile || fileToolsSaving}
								onChange={(permission) =>
									handleFileToolsPermissionChange('create_video', { permission })
								}
								{...timed('create_video')}
							/>
						}
					/>
				)}
				{modelTools.map(([id, settings]) => (
						<SettingsRow
							key={id}
							title={id}
							smallMedia
							media={<Sparkles className="size-5 shrink-0 text-muted-foreground" />}
							actions={
								<ToolPermissionControl
									name={id}
									value={settings.permission}
									disabled={fileToolsSaving}
									onChange={(permission) =>
										handleFileToolsPermissionChange(id, { permission })
									}
									{...timed(id)}
								/>
							}
						/>
					))}
						</>
					)}
				</SettingsPanel>
			)}
			{fileToolsError && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{fileToolsError}
				</SettingsNotice>
			)}
		</SettingsPageShell>
	);
};

export default ToolsPage;
