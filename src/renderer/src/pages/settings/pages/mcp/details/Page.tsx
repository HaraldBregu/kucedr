import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { AlertTriangle, FlaskConical, Globe, HardDrive, Hash, Plug, RefreshCw } from '@kucedr/icons';
import type { McpData, McpServerInfo, McpTestResult, McpToolDetail } from '@shared/mcp_types';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../../components';
import type { AgentToolPermission } from '@shared/agent_tools';
import { catalogServer } from '../catalog_server';
import { McpServerForm } from '../components/McpServerForm';
import { ToolPermissionControl } from '../../assistant/tools/Permission';
import Meta from '../../plugins/Meta';

const McpDetailsPage: React.FC = () => {
	const { t } = useTranslation();
	const { mcpServerId } = useParams<{ mcpServerId: string }>();
	const id = mcpServerId ?? '';
	const [server, setServer] = useState<McpServerInfo | null>(null);
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [testing, setTesting] = useState(false);
	const [error, setError] = useState('');
	const [success, setSuccess] = useState('');
	const [testResult, setTestResult] = useState<McpTestResult>();
	const [tools, setTools] = useState<readonly McpToolDetail[]>([]);
	const [saved, setSaved] = useState(false);

	const load = useCallback(async (): Promise<void> => {
		setLoading(true);
		setError('');
		try {
			const [registry, catalog, services] = await Promise.all([
				window.mcp.registry(),
				window.mcp.catalog(id),
				window.app.mcps(),
			]);
			const configured = registry.servers.find((entry) => entry.id === id);
			const service = services.find((entry) => entry.id === id);
			setSaved(Boolean(configured));
			setServer(configured ?? (service ? catalogServer(service) : null));
			setTools(catalog?.toolDetails ?? []);
		} catch (caught) {
			setServer(null);
			setError(caught instanceof Error ? caught.message : String(caught));
		} finally {
			setLoading(false);
		}
	}, [id]);

	useEffect(() => {
		void Promise.resolve().then(load);
	}, [load]);

	const save = async (serverId: string, data: McpData): Promise<void> => {
		if (!server) return;
		setSaving(true);
		setError('');
		setSuccess('');
		setTestResult(undefined);
		try {
			if (server.source === 'local' && data.type === 'stdio') {
				setServer(await window.mcp.configureLocal(serverId, data));
			} else {
				await window.mcp.upsert(serverId, data);
				const registry = await window.mcp.registry();
				setServer(registry.servers.find((entry) => entry.id === serverId) ?? null);
				setSaved(true);
			}
			setTools((await window.mcp.catalog(serverId))?.toolDetails ?? []);
			setSuccess(t('settings.mcp.savedNotice', 'MCP server saved.'));
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
			throw caught;
		} finally {
			setSaving(false);
		}
	};

	const signedIn = async (): Promise<void> => {
		try {
			const [registry, catalog] = await Promise.all([window.mcp.registry(), window.mcp.catalog(id)]);
			setServer((current) => registry.servers.find((entry) => entry.id === id) ?? current);
			setTools(catalog?.toolDetails ?? []);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		}
	};

	const test = async (): Promise<void> => {
		if (!server) return;
		setTesting(true);
		setError('');
		try {
			const result = await window.mcp.test(server.id);
			setTestResult(result);
			if (result.ok) setTools(result.toolDetails ?? []);
		} catch (caught) {
			setTestResult({
				ok: false,
				tools: [],
				toolCount: 0,
				durationMs: 0,
				error: caught instanceof Error ? caught.message : String(caught),
			});
		} finally {
			setTesting(false);
		}
	};

	const setPermission = async (
		toolName: string,
		permission: AgentToolPermission
	): Promise<void> => {
		if (!server) return;
		setError('');
		try {
			await window.mcp.setToolPermission(server.id, toolName, permission);
			setTools((current) =>
				current.map((tool) => (tool.name === toolName ? { ...tool, permission } : tool))
			);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		}
	};

	if (loading) {
		return (
			<SettingsPageShell>
				<SettingsPageHeader title={t('settings.integrations.mcpType', 'MCP server')} />
				<SettingsPanel>
					<SettingsLoadingRows rows={4} />
				</SettingsPanel>
			</SettingsPageShell>
		);
	}

	if (!server) {
		return (
			<SettingsPageShell>
				<SettingsPageHeader title={t('settings.integrations.mcpType', 'MCP server')} />
				{error && (
					<SettingsNotice variant="destructive" icon={AlertTriangle}>
						{error}
					</SettingsNotice>
				)}
				<SettingsPanel>
					<SettingsEmptyState
						icon={Plug}
						title={t('settings.mcp.notFoundTitle', 'Server not found')}
						description={t('settings.mcp.notFoundDescription', 'The MCP server may have been removed.')}
						className="min-h-28"
					/>
				</SettingsPanel>
			</SettingsPageShell>
		);
	}

	const title = server.data.name ?? server.id;
	const description =
		server.source === 'local'
			? (server.path ?? t('settings.mcp.filesystemPackage', 'Filesystem package'))
			: server.data.type === 'http'
				? server.data.url
				: t('settings.mcp.localCommand', 'Configured local command');

	return (
		<SettingsPageShell>
			<header className="mb-6 flex items-start gap-4 py-2">
				<div className="min-w-0 flex-1">
					<div className="mb-4 flex size-16 items-center justify-center rounded-2xl border border-border bg-muted/50 p-2 text-muted-foreground">
						<Plug className="size-6" aria-hidden="true" />
					</div>
					<h1 className="text-3xl font-normal leading-9 text-foreground">{title}</h1>
					<p className="mt-1.5 max-w-2xl break-all text-base leading-5 text-muted-foreground">{description}</p>
					<Meta rows={[
						{ key: 'id', title: 'ID', icon: Hash, value: server.id },
						{ key: 'type', title: t('settings.services.type', 'Type'), icon: server.data.type === 'http' ? Globe : HardDrive, value: server.data.type === 'http' ? t('settings.filter.categories.remote', 'Remote') : t('settings.filter.categories.local', 'Local') },
						{ key: 'plugin', title: t('settings.services.plugin', 'Plugin'), icon: Plug, value: server.plugin?.name },
					].filter((row) => row.value)} />
				</div>
				<Switch
					checked={server.data.enabled !== false}
					disabled={saving || testing || (server.data.type === 'http' && server.data.url.includes('{tenantId}'))}
					onCheckedChange={(enabled) =>
						void save(server.id, { ...server.data, enabled })
							.then(() => (enabled ? test() : undefined))
							.catch(() => undefined)
					}
					aria-label={t(server.data.enabled === false ? 'settings.mcp.enableNamed' : 'settings.mcp.disableNamed', { name: title, defaultValue: `${server.data.enabled === false ? 'Enable' : 'Disable'} {{name}}` })}
				/>
			</header>

			{!saved && (
				<SettingsNotice>
					{server.data.type === 'http' && server.data.url.includes('{tenantId}')
						? t('settings.mcp.unsavedTenant', 'Provided by a plugin. Replace {tenantId} in the URL with your tenant ID, add the client ID, then save to add it.')
						: t('settings.mcp.unsaved', 'Provided by a plugin and not added yet. Turn it on or save the configuration to add it.')}
				</SettingsNotice>
			)}
			{server.data.type === 'stdio' && (
				<SettingsNotice>
					{t('settings.mcp.localTrust', "Save, enable or test only local server commands you trust. They run with your desktop account's privileges.")}
				</SettingsNotice>
			)}
			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}
			{success && <SettingsNotice autoDismiss>{success}</SettingsNotice>}
			{server.diagnostic && !testResult && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{server.diagnostic}
				</SettingsNotice>
			)}

			<SettingsSection
				title={t('settings.integrations.plugin.configuration', 'Configuration')}
				description={
					server.source === 'local'
						? t('settings.mcp.savedToPackage', 'Changes are saved to this package’s mcp.json.')
						: t('settings.mcp.savedToSettings', 'Changes are saved in Kucedr settings.')
				}
			>
				<SettingsPanel>
					<McpServerForm initial={{ id: server.id, entry: server.data }} onSubmit={save} onSignedIn={() => void signedIn()} />
				</SettingsPanel>
				<div className="flex flex-wrap items-center gap-2 px-0.5 py-1">
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => void test()}
						disabled={testing || saving || !saved}
					>
						{testing ? (
							<RefreshCw className="size-3.5 animate-spin" />
						) : (
							<FlaskConical className="size-3.5" />
						)}
						{testing ? t('settings.mcp.testing', 'Testing') : t('settings.modelServices.test', 'Test')}
					</Button>
				</div>
				{testResult && (
					<SettingsNotice
						variant={testResult.ok ? 'default' : 'destructive'}
						icon={testResult.ok ? undefined : AlertTriangle}
					>
						{testResult.ok
							? `${t('settings.mcp.toolCount', { count: testResult.toolCount, defaultValue: '{{count}} tools' })} · ${testResult.durationMs} ms`
							: testResult.error || t('settings.mcp.connectFailed', 'Unable to connect.')}
					</SettingsNotice>
				)}
			</SettingsSection>

			<SettingsSection title={t('settings.modelServices.tools', 'Tools')} description={t('settings.mcp.toolsDescription', 'Default permission for each tool on this server.')}>
				{tools.length === 0 && (
					<SettingsNotice>{t('settings.mcp.noToolsYet', 'No tools loaded yet. Run Test to load them.')}</SettingsNotice>
				)}
				{tools.length > 0 && (
					<SettingsPanel>
						{tools.map((tool) => (
							<div key={tool.name} className="border-b border-border/60 last:border-b-0">
								<SettingsRow
									className="after:hidden"
									title={tool.name}
									description={tool.description}
									actions={
										<ToolPermissionControl
											name={tool.name}
											value={tool.permission ?? 'ask'}
											disabled={saving}
											onChange={(permission) => void setPermission(tool.name, permission)}
										/>
									}
								/>
								{tool.inputSchema && (
									<details className="px-4 pb-3 text-xs">
										<summary className="cursor-pointer text-muted-foreground">{t('settings.mcp.inputSchema', 'Input schema')}</summary>
										<pre className="mt-2 max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(tool.inputSchema, null, 2)}</pre>
									</details>
								)}
							</div>
						))}
					</SettingsPanel>
				)}
			</SettingsSection>
		</SettingsPageShell>
	);
};

export default McpDetailsPage;
