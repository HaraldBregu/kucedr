import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ChevronRight, Globe, HardDrive, Plug, PlugZap } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { McpData, McpRegistry, McpServerInfo } from '@shared/mcp_types';
import type { CatalogService } from '@shared/provider_types';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
} from '../../components';
import { catalogServer } from './catalog_server';
import { MicrosoftConnect } from './components/McpConnect';
import { SettingsFilter } from '../../components/filter';
import { useSettingsFilter } from '../../hooks/filter';

const McpPage = (): React.JSX.Element => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [registry, setRegistry] = useState<McpRegistry>({ servers: [], diagnostics: [] });
	const [loading, setLoading] = useState(true);
	const [savingId, setSavingId] = useState<string | null>(null);
	const [error, setError] = useState('');
	const [catalog, setCatalog] = useState<readonly CatalogService[]>([]);
	const [connecting, setConnecting] = useState<CatalogService | null>(null);

	const load = useCallback(async (): Promise<void> => {
		setLoading(true);
		setError('');
		try {
			const [nextRegistry, nextCatalog] = await Promise.all([
				window.mcp.registry(),
				window.app.mcps(),
			]);
			setRegistry(nextRegistry);
			setCatalog(nextCatalog);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void Promise.resolve().then(load);
	}, [load]);

	const save = async (id: string, data: McpData): Promise<void> => {
		setError('');
		try {
			await window.mcp.upsert(id, data);
			await load();
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
			throw caught;
		}
	};

	const available = catalog.filter(
		(service) =>
			!registry.servers.some(
				(server) =>
					server.id === service.id ||
					(server.data.type === 'http' && server.data.url === service.url)
			)
	);

	const servers = [...registry.servers, ...available.map(catalogServer)];
	const categoryOf = (server: McpServerInfo): string =>
		server.data.type === 'http' ? 'remote' : 'local';
	const filter = useSettingsFilter(servers, {
		text: (server) => `${server.data.name ?? ''} ${server.id} ${server.plugin?.name ?? ''}`,
		category: categoryOf,
	});

	const addService = async (
		service: CatalogService,
		configuration?: { readonly url: string; readonly clientId: string }
	): Promise<boolean> => {
		setSavingId(service.id);
		try {
			await save(service.id, {
				type: 'http',
				name: service.name,
				url: configuration?.url ?? service.url ?? '',
				...(configuration ? { client_id: configuration.clientId } : {}),
				enabled: true,
			});
			await window.mcp.test(service.id).catch(() => undefined);
			await load();
			return true;
		} catch {
			return false;
		} finally {
			setSavingId(null);
		}
	};

	const setEnabled = async (server: McpServerInfo, enabled: boolean): Promise<void> => {
		const service = available.find((item) => item.id === server.id);
		if (service) {
			if (service.url?.includes('{tenantId}')) {
				setError('');
				setConnecting(service);
			} else await addService(service);
			return;
		}
		setSavingId(server.id);
		try {
			if (server.source === 'local' && server.data.type === 'stdio') {
				setError('');
				await window.mcp.configureLocal(server.id, { ...server.data, enabled });
				await load();
			} else await save(server.id, { ...server.data, enabled });
			if (enabled) {
				await window.mcp.test(server.id);
				await load();
			}
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		} finally {
			setSavingId(null);
		}
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.integrations.plugin.mcp', 'MCP servers')}
				description={t('settings.mcp.pageDescription', 'Manage remote services and local MCP server packages.')}
			/>

			<SettingsFilter filter={filter} />

			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}
			{registry.diagnostics.map((diagnostic) => (
				<SettingsNotice key={diagnostic.path} variant="destructive" icon={AlertTriangle}>
					{diagnostic.name}: {diagnostic.error}
				</SettingsNotice>
			))}

			{!loading && servers.length === 0 && (
				<SettingsEmptyState
					icon={PlugZap}
					title={t('settings.mcp.empty', 'No MCP servers')}
					description={t('settings.mcp.noneAvailable', 'No MCP servers are available.')}
				/>
			)}

			{(loading || servers.length > 0) && (
				<section className="pb-4">
					{loading ? (
						<SettingsPanel>
							<SettingsLoadingRows rows={2} />
						</SettingsPanel>
					) : (
						<div className="grid grid-cols-1 gap-3">
							{filter.items.map((server) => {
								const title = server.data.name ?? server.id;
								const enabled = server.data.enabled !== false;
								const open = (): void =>
									void navigate(`/settings/mcp/${encodeURIComponent(server.id)}`);
								return (
									<Card
										key={server.id}
										size="sm"
										role="link"
										tabIndex={0}
										className="cursor-pointer transition-colors hover:bg-muted hover:ring-foreground/20 focus-visible:bg-muted focus-visible:ring-foreground/20"
										onClick={open}
										onKeyDown={(event) => {
											if (
												event.target === event.currentTarget &&
												(event.key === 'Enter' || event.key === ' ')
											) {
												event.preventDefault();
												open();
											}
										}}
									>
										<CardHeader className="flex flex-1 items-center gap-3">
											<div className="flex min-w-0 flex-1 flex-col gap-1">
												<CardTitle className="truncate">{title}</CardTitle>
												<div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
													<span className="flex items-center gap-1">
														{server.data.type === 'http' ? (
															<Globe className="size-3" aria-hidden="true" />
														) : (
															<HardDrive className="size-3" aria-hidden="true" />
														)}
														{t(`settings.filter.categories.${categoryOf(server)}`)}
													</span>
													{enabled && (
														<span>
															{savingId === server.id
																? t('settings.mcp.loadingTools', 'Loading tools')
																: server.toolCount === undefined
																	? t('settings.mcp.noToolsLoaded', 'No tools loaded')
																	: t('settings.mcp.toolCount', { count: server.toolCount, defaultValue: '{{count}} tools' })}
														</span>
													)}
													{server.plugin && (
														<span className="flex items-center gap-1">
															<Plug className="size-3" aria-hidden="true" />
															{server.plugin.name}
														</span>
													)}
												</div>
												{enabled && server.diagnostic && (
													<p className="line-clamp-2 break-words text-xs text-destructive">{server.diagnostic}</p>
												)}
											</div>
											<Switch
												checked={enabled}
												disabled={savingId === server.id}
												onClick={(event) => event.stopPropagation()}
												onKeyDown={(event) => event.stopPropagation()}
												onCheckedChange={(checked) => void setEnabled(server, checked)}
												aria-label={t(enabled ? 'settings.mcp.disableNamed' : 'settings.mcp.enableNamed', { name: title, defaultValue: `${enabled ? 'Disable' : 'Enable'} {{name}}` })}
											/>
											<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
										</CardHeader>
									</Card>
								);
							})}
						</div>
					)}
				</section>
			)}

			<MicrosoftConnect
				service={connecting}
				onClose={() => setConnecting(null)}
				onConnect={(url, clientId) =>
					connecting ? addService(connecting, { url, clientId }) : Promise.resolve(false)
				}
				saving={savingId === connecting?.id}
				error={error}
			/>
		</SettingsPageShell>
	);
};

export default McpPage;
