import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import {
	AlertTriangle,
	BrainCircuit,
	ChevronRight,
	History,
	Layers,
	Mic,
	Network,
	Workflow,
	Wrench,
} from '@kucedr/icons';
import { Switch } from '@/components/ui/switch';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';
import { ModelProviderConfiguration } from '../../components/model-configuration';
import { AgentMediaModelConfiguration } from './media';
import { CHAT_MEDIA_MODELS, type ChatMediaModel } from './mediamodels';
import { useChatModel } from './chatmodel';
import { CompactSelect } from './compact';
import { SubagentSelect } from './subagent';
import { Budgets } from './budgets';

const AssistantPage: React.FC = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const model = useChatModel();
	const { state, current, overridden, refresh, handleChange } = model;
	const mediaRow = (kind: ChatMediaModel): React.JSX.Element => {
		const item = CHAT_MEDIA_MODELS[kind];
		return (
			<AgentMediaModelConfiguration
				key={kind}
				api={item.api()}
				capability={item.capability}
				idPrefix={`chat-${kind}`}
				title={t(item.titleKey)}
				description={t(item.descriptionKey)}
				icon={item.icon}
				showSelectedModel
				buttonDropdown
				onOpen={() => navigate(`/settings/agent/${kind}`)}
			/>
		);
	};
	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.modelServices.chatName')}
				description={t('settings.modelServices.kucedrDescription')}
			/>

			{state.error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{state.error}
				</SettingsNotice>
			)}

			<SettingsPanel>
				{current !== DEFAULT_WORKSPACE && (
					<SettingsRow
						title={t('spaces.defaultModel')}
						description={t('spaces.defaultModelDescription')}
						actions={
							<Switch
								aria-label={t('spaces.defaultModel')}
								checked={!overridden}
								disabled={state.loading || state.saving}
								onCheckedChange={(checked) =>
									void (checked
										? window.agent.clearModel()
										: window.agent.getModelId().then((id) => window.agent.setModelId(id ?? state.modelId))
									).then(refresh)
								}
							/>
						}
					/>
				)}
				<ModelProviderConfiguration
					configState={state}
					idPrefix="assistant"
					triggerTitle={t('settings.modelServices.llmModel')}
					description={t('settings.modelServices.modelDescription')}
					icon={BrainCircuit}
					showSelectedModel
					buttonDropdown
					onOpen={() => navigate('/settings/agent/llm')}
					onChange={(providerId, modelId) => void handleChange(providerId, modelId)}
				/>

				<SettingsRow
					title={t('settings.modelServices.compactModel')}
					icon={Layers}
					description={t('settings.modelServices.compactModelDescription')}
					onClick={() => navigate('/settings/agent/compaction')}
					actions={
						<>
							<div onClick={(event) => event.stopPropagation()}>
								<CompactSelect model={model} />
							</div>
							<ChevronRight className="size-4 text-muted-foreground" />
						</>
					}
				/>

				<SettingsRow
					title={t('settings.modelServices.subagentModel')}
					icon={Workflow}
					description={t('settings.modelServices.subagentModelDescription')}
					actions={<SubagentSelect model={model} />}
				/>

				{mediaRow('voice')}

				<AgentMediaModelConfiguration
					api={window.models.transcribe}
					capability="speech-to-text"
					idPrefix="agent-transcription"
					title={t('settings.modelServices.transcriptionName')}
					description={t('settings.modelServices.transcriptionDescription')}
					showIcon
					icon={Mic}
					showFieldLabel={false}
					grouped
					showSelectedModel
					buttonDropdown
					showContentSeparator={false}
					showOptions={false}
					collapsible={false}
				/>
			</SettingsPanel>

			<Budgets />

			<SettingsSection title={t('settings.overview.groups.mlModels')}>
				<SettingsPanel>{(['music', 'image', 'video'] as const).map(mediaRow)}</SettingsPanel>
			</SettingsSection>

			<SettingsPanel>
				<Link to="/settings/agent/tools" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.modelServices.tools')}
						description={t('settings.modelServices.toolsDescription')}
						media={<Wrench className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto] after:hidden"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
				<Link to="/settings/agent/mcp-tools" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.modelServices.agentTools.mcp.title')}
						description={t('settings.modelServices.agentTools.mcp.description')}
						media={<Network className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto] after:hidden"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
			</SettingsPanel>

			<SettingsPanel>
				<div
					role="button"
					tabIndex={0}
					className="cursor-pointer hover:bg-muted/40"
					onClick={() => navigate('/settings/agent/chathistory')}
					onKeyDown={(event) => {
						if (event.key === 'Enter' || event.key === ' ') {
							event.preventDefault();
							navigate('/settings/agent/chathistory');
						}
					}}
				>
					<SettingsRow
						title={t('settings.chatHistory.title')}
						media={<History className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						description={t('settings.chatHistory.description')}
						className="grid-cols-[minmax(0,1fr)_auto] after:hidden"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</div>
			</SettingsPanel>
		</SettingsPageShell>
	);
};

export default AssistantPage;
