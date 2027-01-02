import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban, ChevronDown, CircleCheck, Hand, Network } from '@kucedr/icons';
import type { McpRegistry, McpTestResult } from '@shared/mcp_types';
import type {
	AgentToolConfiguration,
	AgentToolReference,
} from '../../../../../../../shared/agent_tools';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SettingsEmptyState, SettingsLoadingRows, SettingsNotice, SettingsPanel, SettingsRow, SettingsSection } from '../../../components';
import { firstErrorMessage } from '../../../components/model-configuration-state';
import { ToolPermissionControl } from './Permission';

type McpProps = {
	settings: Record<string, Record<string, AgentToolConfiguration>>;
	disabled: boolean;
	onChange: (tool: AgentToolReference, settings: AgentToolConfiguration) => void;
	onChangeAll: (tools: AgentToolReference[], settings: AgentToolConfiguration) => void;
};

const ALL = [
	{ permission: 'allow', icon: CircleCheck },
	{ permission: 'ask', icon: Hand },
	{ permission: 'deny', icon: Ban },
] as const;

export default function Mcp({ settings, disabled, onChange, onChangeAll }: McpProps): React.JSX.Element {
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
	const enabledServers = servers.filter((server) => server.data.enabled !== false);
	// Every tool in the saved catalog of each enabled server; a server never tested has none listed.
	const setAll = (permission: AgentToolConfiguration['permission']): void => {
		setError(null);
		void Promise.all(
			enabledServers.map((server) =>
				window.mcp
					.catalog(server.id)
					.then((catalog) =>
						(catalog?.ok ? catalog.tools : []).map((toolName): AgentToolReference => ({ kind: 'mcp', serverId: server.id, toolName }))
					)
			)
		).then(
			(lists) => onChangeAll(lists.flat(), { permission }),
			(failure) => setError(firstErrorMessage(failure, t(`${prefix}.inspectError`)))
		);
	};

	return (
		<SettingsSection
			title={t(`${prefix}.title`)}
			description={t(`${prefix}.description`)}
			action={
				enabledServers.length > 0 && (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="outline" size="sm" disabled={disabled}>
								{t(`${prefix}.setAll`)}
								<ChevronDown />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							{ALL.map(({ permission, icon: Icon }) => (
								<DropdownMenuItem key={permission} onSelect={() => setAll(permission)}>
									<Icon />
									{t(`${prefix}.all.${permission}`)}
								</DropdownMenuItem>
							))}
						</DropdownMenuContent>
					</DropdownMenu>
				)
			}
		>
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
