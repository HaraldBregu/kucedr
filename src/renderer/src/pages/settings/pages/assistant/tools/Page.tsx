import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Image as ImageIcon, Search as SearchIcon, Sparkles } from '@kucedr/icons';
import { Input } from '@/components/ui/input';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../../components';
import { firstErrorMessage } from '../../../components/model-configuration-state';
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
	const [toolProfile, setToolProfile] = useState<AgentToolProfile | null>(null);
	const [fileToolsSaving, setFileToolsSaving] = useState(false);
	const [fileToolsError, setFileToolsError] = useState<string | null>(null);
	const [query, setQuery] = useState('');
	const needle = query.trim().toLowerCase();
	const matches = (...texts: string[]): boolean =>
		!needle || texts.some((text) => text.toLowerCase().includes(needle));
	const filteredToolGroups = ORDERED_AGENT_TOOL_GROUPS.map((group) => ({
		...group,
		tools: group.tools.filter(
			([name, id, description]) =>
				isAgentToolAllowedForProfile(profile, { kind: 'builtin', id }) &&
				matches(t(`agentTools.names.${name}`, { defaultValue: name }), id, t(`agentTools.descriptions.${id}`, { defaultValue: description }))
		),
	}));
	const showSearchWeb = matches(t('agentTools.names.Search web', 'Search web'), 'search_web', t('settings.searchEngine.defaultDescription'));
	const showMediaTool = isAgentToolAllowedForProfile(profile, { kind: 'builtin', id: 'media' }) && matches(
		'media',
		t('settings.modelServices.mediaToolName'),
		t('settings.modelServices.mediaToolDescription')
	);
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
	const showMedia = profile !== 'tasks' && (showMediaTool || modelTools.length > 0);

	useEffect(() => {
		void window.agent.getToolProfile(profile).then(setToolProfile, (error) => {
			setFileToolsError(firstErrorMessage(error, t('settings.modelServices.loadError')));
		});
	}, [profile, t]);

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
						<SettingsRow
							title={t('agentTools.names.Search web', 'Search web')}
							media={<SearchIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
							description={t('settings.searchEngine.defaultDescription')}
							actions={
								<ToolPermissionControl
									name={t('agentTools.names.Search web', 'Search web')}
									value={toolProfile?.tools?.search_web?.permission ?? 'allow'}
									disabled={!toolProfile || fileToolsSaving}
									onChange={(permission) =>
										handleFileToolsPermissionChange('search_web', { permission })
									}
									{...timed('search_web')}
								/>
							}
						/>
					)}
					{visibleGroups.flatMap((group) =>
						group.tools.map(([toolName, id, description]) => {
							const Icon = group.icon;
							const name = t(`agentTools.names.${toolName}`, { defaultValue: toolName });
						const settings = toolProfile?.tools?.[id] ?? { permission: 'allow' };
						return (
							<SettingsRow
								key={id}
								title={name}
								media={
									<Icon
										className="size-5 shrink-0 text-muted-foreground"
										aria-hidden="true"
									/>
								}
								description={t(`agentTools.descriptions.${id}`, { defaultValue: description })}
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
				{showMediaTool && (
					<SettingsRow
						title={t('settings.modelServices.mediaToolName')}
						description={t('settings.modelServices.mediaToolDescription')}
						media={<ImageIcon className="size-5 shrink-0 text-muted-foreground" />}
						actions={
							<ToolPermissionControl
								name={t('settings.modelServices.mediaToolName')}
								value={toolProfile?.tools?.media?.permission ?? 'allow'}
								disabled={!toolProfile || fileToolsSaving}
								onChange={(permission) =>
									handleFileToolsPermissionChange('media', { permission })
								}
								{...timed('media')}
							/>
						}
					/>
				)}
				{modelTools.map(([id, settings]) => (
						<SettingsRow
							key={id}
							title={id}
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
