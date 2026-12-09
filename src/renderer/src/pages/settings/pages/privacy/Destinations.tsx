import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { buttonVariants } from '@/components/ui/button';
import { SettingsNotice, SettingsPanel, SettingsRow, SettingsSection } from '../../components';

const MEDIA = ['text', 'image', 'sound', 'video', 'transcribe', 'voice', 'realtimeVoice'] as const;
const CASE_HOSTS = {
	opensanctions: 'api.opensanctions.org',
	urlscan: 'urlscan.io',
	virustotal: 'www.virustotal.com',
} as const;

const engineHost = (search: string): string => {
	const address = search.replace('%s', '');
	return URL.canParse(address) ? new URL(address).host : search;
};

interface Destination {
	title: string;
	name: string;
	description: string;
	retention?: string;
}

export function Destinations(): React.JSX.Element {
	const { t } = useTranslation();
	const [destinations, setDestinations] = useState<Destination[]>([]);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		let active = true;
		void Promise.all([
			window.agent.getProvider(),
			window.search.getSettings(),
			window.search.listProviders(),
			window.models.embedding.getProviderId(),
			window.provider.getModelProviders(),
			window.database.getConfiguration(),
			window.database.list(),
			window.storage.getSettings(),
			window.storage.listProviders(),
			Promise.all(MEDIA.map((slot) => window.models[slot].getProviderId())),
			window.mcp.list(),
			window.plugins.traffic(),
			window.app.getUpdateChannel(),
			window.memory.getConfig(),
			window.tasks.getRuntime(),
			window.auth.getState(),
			window.coding.listHarnesses().then((list) =>
				Promise.all(
					list.map(async (harness) => ({
						name: harness.name,
						accounts: await window.coding
							.listModels(harness.id)
							.then((catalog) =>
								catalog.providers
									.filter((provider) => provider.configured)
									.flatMap((provider) => (provider.accounts?.length ? provider.accounts : [provider]))
							)
							.catch(() => []),
					}))
				)
			),
			window.drive.status(),
			window.agent.getCompactModel(),
			window.browserPane.library(),
			window.workspaces.list().then((state) =>
				Promise.all(
					state.workspaces
						.filter((workspace) => workspace.sealed)
						.map(async (workspace) => ({
							name: workspace.name,
							services: await window.workspaces.caseServices(workspace.id).catch(() => null),
							stamp: await window.workspaces.caseTimestampService(workspace.id),
						}))
				)
			),
		]).then(
			([chat, search, searchProviders, embeddingId, modelProviders, database, databases, sync, storage, media, mcp, traffic, updates, memory, taskModel, account, agents, drive, compact, browser, cases]) => {
				if (!active) return;
				const next: Destination[] = [];
				const retention = (id: string): string | undefined =>
					modelProviders.find((provider) => provider.id === id)?.retention;
				if (chat) {
					next.push({
						title: t('settings.privacy.destinations.chat'),
						name: chat.name,
						description: t('settings.privacy.destinations.chatDescription'),
						retention: retention(chat.id),
					});
				}
				if (compact.providerId && compact.providerId !== chat?.id) {
					next.push({
						title: t('settings.privacy.destinations.compaction'),
						name: modelProviders.find((provider) => provider.id === compact.providerId)?.name ?? compact.providerId,
						description: t('settings.privacy.destinations.compactionDescription'),
						retention: retention(compact.providerId),
					});
				}
				if (search.engineId) {
					next.push({
						title: t('settings.privacy.destinations.search'),
						name: searchProviders.find((provider) => provider.id === search.engineId)?.name ?? search.engineId,
						description: t('settings.privacy.destinations.searchDescription'),
					});
				}
				if (embeddingId) {
					next.push({
						title: t('settings.privacy.destinations.embedding'),
						name: modelProviders.find((provider) => provider.id === embeddingId)?.name ?? embeddingId,
						description: t('settings.privacy.destinations.embeddingDescription'),
						retention: retention(embeddingId),
					});
				}
				const mediaIds = [...new Set(media.filter((id): id is string => Boolean(id)))];
				const mediaNames = mediaIds.map(
					(id) => modelProviders.find((provider) => provider.id === id)?.name ?? id
				);
				if (mediaNames.length) {
					next.push({
						title: t('settings.privacy.destinations.media'),
						name: mediaNames.join(', '),
						description: t('settings.privacy.destinations.mediaDescription'),
						retention: mediaIds
							.flatMap((id, index) => (retention(id) ? [`${mediaNames[index]}: ${retention(id)}`] : []))
							.join(' '),
					});
				}
				const hosts = [
					...new Set(
						Object.values(mcp).flatMap((server) => {
							if (server.type !== 'http') return [];
							try {
								return [new URL(server.url).host];
							} catch {
								return [];
							}
						})
					),
				];
				if (hosts.length) {
					next.push({
						title: t('settings.privacy.destinations.tools'),
						name: hosts.join(', '),
						description: t('settings.privacy.destinations.toolsDescription'),
					});
				}
				if (database.providerId && database.databaseId) {
					const service = databases.find(
						(item) => item.providerId === database.providerId && item.databaseId === database.databaseId
					);
					if (service) {
						next.push({
							title: t('settings.privacy.destinations.knowledge'),
							name: `${service.providerName} · ${service.databaseName}`,
							description: t('settings.privacy.destinations.knowledgeDescription'),
						});
					}
				}
				if (sync.syncEnabled && sync.providerId) {
					const provider = storage.find((item) => item.id === sync.providerId);
					if (provider) {
						next.push({
							title: t('settings.privacy.destinations.backup'),
							name: provider.name,
							description: t('settings.privacy.destinations.backupDescription'),
						});
					}
				}
				if (updates !== 'off') {
					next.push({
						title: t('settings.privacy.destinations.updates'),
						name: 'GitHub',
						description: t('settings.privacy.destinations.updatesDescription'),
					});
				}
				if (memory.enabled && memory.providerId) {
					next.push({
						title: t('settings.privacy.destinations.memory'),
						name: modelProviders.find((provider) => provider.id === memory.providerId)?.name ?? memory.providerId,
						description: t('settings.privacy.destinations.memoryDescription'),
						retention: retention(memory.providerId),
					});
				}
				if (taskModel) {
					next.push({
						title: t('settings.privacy.destinations.tasks'),
						name: modelProviders.find((provider) => provider.id === taskModel.providerId)?.name ?? taskModel.providerId,
						description: t('settings.privacy.destinations.tasksDescription'),
						retention: retention(taskModel.providerId),
					});
				}
				next.push({
					title: t('settings.privacy.destinations.modelLists'),
					name: t('settings.privacy.destinations.modelListsName'),
					description: t('settings.privacy.destinations.modelListsDescription'),
				});
				next.push({
					title: t('settings.privacy.destinations.catalogue'),
					name: 'raw.githubusercontent.com, github.com, release-assets.githubusercontent.com',
					description: t('settings.privacy.destinations.catalogueDescription'),
				});
				if (account.status !== 'unconfigured') {
					next.push({
						title: t('settings.privacy.destinations.account'),
						name: account.host ?? 'Supabase',
						description: t('settings.privacy.destinations.accountDescription'),
					});
				}
				next.push({
					title: t('settings.privacy.destinations.previews'),
					name: t('settings.privacy.destinations.siteName'),
					description: t('settings.privacy.destinations.previewsDescription'),
				});
				next.push({
					title: t('settings.privacy.destinations.pages'),
					name: t('settings.privacy.destinations.siteName'),
					description: t('settings.privacy.destinations.pagesDescription'),
				});
				next.push({
					title: t('settings.privacy.destinations.browsing'),
					name: t('settings.privacy.destinations.browsingName', { engine: engineHost(browser.search) }),
					description: t('settings.privacy.destinations.browsingDescription'),
				});
				for (const agent of agents) {
					if (!agent.accounts.length) continue;
					next.push({
						title: t('settings.privacy.destinations.coding', { name: agent.name }),
						name: agent.accounts.map((item) => item.name).join(', '),
						description: t('settings.privacy.destinations.codingDescription'),
					});
				}
				if (drive) {
					next.push({
						title: t('settings.privacy.destinations.drive'),
						name: 'www.googleapis.com, oauth2.googleapis.com',
						description: t('settings.privacy.destinations.driveDescription'),
					});
				}
				next.push({
					title: t('settings.privacy.destinations.maps'),
					name: 'tile.openstreetmap.org',
					description: t('settings.privacy.destinations.mapsDescription'),
				});
				for (const entry of cases) {
					const caseHosts: string[] = [entry.services?.screening, entry.services?.scanning].flatMap((service) =>
						service ? [CASE_HOSTS[service]] : []
					);
					if (entry.stamp) caseHosts.push(URL.canParse(entry.stamp) ? new URL(entry.stamp).host : entry.stamp);
					if (caseHosts.length) {
						next.push({
							title: t('settings.privacy.destinations.caseServices', { name: entry.name }),
							name: caseHosts.join(', '),
							description: t('settings.privacy.destinations.caseServicesDescription'),
						});
					}
				}
				for (const plugin of traffic) {
					next.push({
						title: plugin.pluginName,
						name: plugin.hosts.join(', '),
						description: t('settings.privacy.destinations.pluginDescription'),
					});
				}
				setDestinations(next);
				setFailed(false);
			},
			() => {
				if (active) setFailed(true);
			}
		);
		return () => {
			active = false;
		};
	}, [t]);

	return (
		<SettingsSection
			title={t('settings.privacy.destinations.title')}
			description={t('settings.privacy.destinations.description')}
		>
			{failed ? (
				<SettingsNotice variant="destructive">
					{t('settings.privacy.destinations.loadError')}
				</SettingsNotice>
			) : (
				<SettingsPanel>
					{destinations.map((destination) => (
						<SettingsRow
							key={destination.title}
							title={destination.title}
							description={
								destination.retention
									? `${destination.description} ${destination.retention}`
									: destination.description
							}
							actions={<span className="text-sm text-foreground">{destination.name}</span>}
						/>
					))}
					<SettingsRow
						title={t('settings.privacy.destinations.extensions')}
						description={t('settings.privacy.destinations.extensionsDescription')}
						actions={
							<Link to="/settings/plugins" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
								{t('settings.privacy.destinations.reviewExtensions')}
							</Link>
						}
					/>
				</SettingsPanel>
			)}
		</SettingsSection>
	);
}
