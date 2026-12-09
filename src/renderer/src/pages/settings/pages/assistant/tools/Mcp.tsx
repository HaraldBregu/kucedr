import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Network } from 'lucide-react';
import type { McpRegistry, McpTestResult } from '@shared/mcp_types';
import type {
	AgentToolConfiguration,
	AgentToolReference,
} from '../../../../../../../shared/agent_tools';
import { Button } from '@/components/ui/button';
import { SettingsEmptyState, SettingsLoadingRows, SettingsNotice, SettingsPanel, SettingsRow, SettingsSection } from '../../../components';
import { firstErrorMessage } from '../../../components/model-configuration-state';
import { ToolPermissionControl } from './Permission';

type McpProps = {
	settings: Record<string, Record<string, AgentToolConfiguration>>;
	disabled: boolean;
	onChange: (tool: AgentToolReference, settings: AgentToolConfiguration) => void;
};

export default function Mcp({ settings, disabled, onChange }: McpProps): React.JSX.Element {
	const { t } = useTranslation();
	const [registry, setRegistry] = useState<McpRegistry | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState<string | null>(null);
	const [results, setResults] = useState<Record<string, McpTestResult>>({});
	const prefix = 'settings.modelServices.agentTools.mcp';

	useEffect(() => {
		let mounted = true;
		void window.mcp.registry().then(
			(next) => {
				if (mounted) setRegistry(next);
			},
			(failure) => {
				if (mounted) setError(firstErrorMessage(failure, t(`${prefix}.loadError`)));
			}
		);
		return () => {
			mounted = false;
		};
	}, [t]);

	const servers = registry?.servers ?? [];

	return (
		<SettingsSection title={t(`${prefix}.title`)} description={t(`${prefix}.description`)}>
			{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
			{!registry && !error && (
				<SettingsPanel>
					<SettingsLoadingRows rows={2} />
				</SettingsPanel>
			)}
			{registry && servers.length === 0 && <SettingsEmptyState title={t(`${prefix}.empty`)} />}
			{servers.length > 0 && (
				<SettingsPanel>
					{servers.map((server) => {
						const result = results[server.id];
						return (
							<div key={server.id}>
								<SettingsRow
									title={server.data.name || server.id}
									description={`${server.id} · ${t(`${prefix}.${server.data.enabled === false ? 'disabled' : 'onDemand'}`)}`}
									icon={Network}
									actions={
										<Button
											variant="outline"
											size="sm"
											disabled={server.data.enabled === false || loading !== null}
											aria-label={`${t(`${prefix}.show`)}: ${server.data.name || server.id}`}
											onClick={() => {
												setLoading(server.id);
												void window.mcp
									.catalog(server.id)
									.then(
										(next) => {
											setResults((current) => ({
												...current,
												[server.id]: next ?? {
													ok: false,
													tools: [],
													toolCount: 0,
													durationMs: 0,
													error: t(`${prefix}.noCatalog`),
												},
											}));
														},
														(failure) => {
															setResults((current) => ({
																...current,
																[server.id]: {
																	ok: false,
																	tools: [],
																	toolCount: 0,
																	durationMs: 0,
																	error: firstErrorMessage(failure, t(`${prefix}.inspectError`)),
																},
															}));
														}
													)
													.finally(() => setLoading(null));
											}}
										>
											{t(`${prefix}.${loading === server.id ? 'loading' : 'show'}`)}
										</Button>
									}
								/>
								{result && !result.ok && (
									<SettingsNotice variant="destructive">
										{result.error || t(`${prefix}.inspectError`)}
									</SettingsNotice>
								)}
								{result?.ok && result.tools.length === 0 && (
									<SettingsNotice>{t(`${prefix}.noTools`)}</SettingsNotice>
								)}
								{result?.ok &&
									result.tools.map((name) => {
										const settingsForTool: AgentToolConfiguration = settings[server.id]?.[name] ?? {
											permission:
												result.toolDetails?.find((tool) => tool.name === name)?.permission ??
												('allow' as const),
										};
										const tool: AgentToolReference = {
											kind: 'mcp',
											serverId: server.id,
											toolName: name,
										};
										return (
											<SettingsRow
												key={name}
												title={name}
												description={server.data.name || server.id}
												actions={
													<ToolPermissionControl
														name={name}
														value={settingsForTool.permission}
														expiresAt={settingsForTool.expiresAt}
														workspace={settingsForTool.workspace}
														disabled={disabled}
														onChange={(permission) => onChange(tool, { permission })}
														onAllowFor={(expiresAt) =>
															onChange(tool, { permission: 'allow', expiresAt })
														}
													/>
												}
											/>
										);
									})}
							</div>
						);
					})}
				</SettingsPanel>
			)}
		</SettingsSection>
	);
}
