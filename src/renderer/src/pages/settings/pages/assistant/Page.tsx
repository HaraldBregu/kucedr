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
	Wrench,
} from 'lucide-react';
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
				smallMedia
				showSelectedModel
				buttonDropdown
				buttonClassName="border-border dark:border-input"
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
						className="items-center"
						actions={
							<Switch
								aria-label={t('spaces.defaultModel')}
								checked={!overridden}
								disabled={state.loading || state.saving}
								onCheckedChange={(checked) =>
									void (checked
										? window.agent.clearModel()
										: window.agent.setModelId(state.modelId)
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
					smallMedia
					showSelectedModel
					buttonDropdown
					buttonClassName="border-border dark:border-input"
					onOpen={() => navigate('/settings/agent/llm')}
					onChange={(providerId, modelId) => void handleChange(providerId, modelId)}
				/>

				<SettingsRow
					title={t('settings.modelServices.compactModel')}
					icon={Layers}
					smallMedia
					description={t('settings.modelServices.compactModelDescription')}
					className="items-center"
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

				{mediaRow('voice')}

				<AgentMediaModelConfiguration
					api={window.models.transcribe}
					capability="speech-to-text"
					idPrefix="agent-transcription"
					title={t('settings.modelServices.transcriptionName')}
					description={t('settings.modelServices.transcriptionDescription')}
					showIcon
					icon={Mic}
					smallMedia
					showFieldLabel={false}
					grouped
					showSelectedModel
					buttonDropdown
					buttonClassName="border-border dark:border-input"
					showContentSeparator={false}
					showOptions={false}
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
						smallMedia
						media={<Wrench className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto] items-center after:hidden"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
				<Link to="/settings/agent/mcp-tools" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.modelServices.agentTools.mcp.title')}
						description={t('settings.modelServices.agentTools.mcp.description')}
						smallMedia
						media={<Network className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto] items-center after:hidden"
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
						smallMedia
						media={<History className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						description={t('settings.chatHistory.description')}
						className="grid-cols-[minmax(0,1fr)_auto] items-center after:hidden"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</div>
			</SettingsPanel>
		</SettingsPageShell>
	);
};

export default AssistantPage;
