import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useMatch } from 'react-router-dom';
import { mcps, storages, vectorDatabases } from '@/lib/providers';
import { useSpaces } from '@/spaces/context';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { SETTINGS_MODEL_SERVICE_ITEMS, SETTINGS_NAVIGATION } from '../navigation';
import { getSystemMedia } from '../pages/general/media/media';

interface SettingsBreadcrumbItem {
	readonly label: string;
	readonly path?: string;
}

const ASSISTANT_SUBPAGE_LABEL_KEYS: Record<string, string> = {
	'/settings/agent/chathistory': 'settings.chatHistory.title',
	'/settings/agent/permissions': 'settings.tabs.permissions',
	'/settings/agent/tools': 'settings.modelServices.tools',
	'/settings/agent/mcp-tools': 'settings.modelServices.agentTools.mcp.title',
	'/settings/agent/llm': 'settings.modelServices.llmModel',
	'/settings/agent/compaction': 'settings.modelServices.compactModel',
	'/settings/agent/voice': 'settings.modelServices.voiceName',
	'/settings/agent/music': 'settings.tabs.music',
	'/settings/agent/image': 'settings.tabs.image',
	'/settings/agent/video': 'settings.tabs.video',
};

function formatAppLabel(appId: string): string {
	return appId
		.split(/[-_\s]+/)
		.filter(Boolean)
		.map((part) => `${part.charAt(0).toLocaleUpperCase()}${part.slice(1)}`)
		.join(' ');
}

export function useSettingsBreadcrumbItems(): readonly SettingsBreadcrumbItem[] {
	const { t } = useTranslation();
	const location = useLocation();
	const { workspaces } = useSpaces();
	const mcpDetailMatch = useMatch('/settings/mcp/:mcpServerId');
	const pluginDetailMatch = useMatch('/settings/plugins/:kind/:providerId/:entryId');
	const modelDetailMatch = useMatch('/settings/models/:type/:providerId/:modelId');
	const appDetailMatch = useMatch('/settings/apps/:appId');
	const appId = decodeURIComponent(appDetailMatch?.params.appId ?? '');
	const [appLabel, setAppLabel] = useState<{ id: string; label: string } | null>(null);
	const installedPluginMatch = useMatch('/settings/plugins/:pluginId');
	const marketplacePluginMatch = useMatch('/settings/plugins/marketplace/:pluginId');
	const pluginId = installedPluginMatch?.params.pluginId ?? marketplacePluginMatch?.params.pluginId ?? '';
	const inMarketplace = Boolean(marketplacePluginMatch);
	const [pluginLabel, setPluginLabel] = useState<{ id: string; label: string } | null>(null);
	const codingDetailMatch = useMatch('/settings/coding/:harnessId');
	const harnessId = codingDetailMatch?.params.harnessId ?? '';
	const [harnessLabel, setHarnessLabel] = useState<{ id: string; label: string } | null>(null);

	useEffect(() => {
		if (!pluginId) return;

		let active = true;
		void (
			inMarketplace
				? window.plugins
						.available()
						.then((available) => available.find((item) => item.id === pluginId)?.title)
				: window.plugins.list().then((installed) => installed.find((item) => item.id === pluginId)?.name)
		)
			.then((label) => {
				if (active && label) setPluginLabel({ id: pluginId, label });
			})
			.catch(() => undefined);

		return () => {
			active = false;
		};
	}, [pluginId, inMarketplace]);

	useEffect(() => {
		if (!appId) return;

		let active = true;
		void window.apps
			.list()
			.then((apps) => {
				const app = apps.find((item) => item.id === appId);
				if (active && app) setAppLabel({ id: appId, label: app.title });
			})
			.catch(() => undefined);

		return () => {
			active = false;
		};
	}, [appId]);

	useEffect(() => {
		if (!harnessId) return;

		let active = true;
		void window.coder
			.listHarnesses()
			.then((harnesses) => {
				const harness = harnesses.find((item) => item.id === harnessId);
				if (active && harness) setHarnessLabel({ id: harnessId, label: harness.name });
			})
			.catch(() => undefined);

		return () => {
			active = false;
		};
	}, [harnessId]);

	if (location.pathname === '/settings') return [];
	if (location.pathname === '/settings/general/persona') {
		return [
			{ label: t('settings.tabs.general'), path: '/settings/general' },
			{ label: t('settings.voiceAgent.title') },
		];
	}
	if (location.pathname === '/settings/browser/passwords') {
		return [
			{ label: t('settings.browser.title'), path: '/settings/browser' },
			{ label: t('settings.browser.passwordsPage.title') },
		];
	}
	if (location.pathname === '/settings/browser/addresses') {
		return [
			{ label: t('settings.browser.title'), path: '/settings/browser' },
			{ label: t('settings.browser.addressesPage.title') },
		];
	}
	if (location.pathname === '/settings/browser/bookmarks') {
		return [
			{ label: t('settings.browser.title'), path: '/settings/browser' },
			{ label: t('settings.browser.bookmarksPage.title') },
		];
	}
	if (location.pathname === '/settings/browser/history') {
		return [
			{ label: t('settings.browser.title'), path: '/settings/browser' },
			{ label: t('settings.browser.historyPage.title') },
		];
	}
	if (location.pathname === '/settings/voice/history') {
		return [
			{ label: t('settings.tabs.voice'), path: '/settings/voice' },
			{ label: t('settings.modelServices.voiceHistoryTitle') },
		];
	}
	if (location.pathname === '/settings/providers') return [{ label: t('settings.tabs.providers') }];
	if (location.pathname === '/settings/knowledge/skipped') {
		return [
			{ label: t('settings.knowledge.title'), path: '/settings/knowledge' },
			{ label: t('settings.knowledge.skippedShow') },
		];
	}
	if (location.pathname === '/settings/voice/model') {
		return [
			{ label: t('settings.tabs.voice'), path: '/settings/voice' },
			{ label: t('settings.modelServices.voiceConfiguration') },
		];
	}
	if (location.pathname === '/settings/memory/model') {
		return [
			{ label: t('settings.memory.title'), path: '/settings/memory' },
			{ label: t('settings.memory.model') },
		];
	}
	if (location.pathname === '/settings/tasks/llm') {
		return [
			{ label: t('settings.tabs.taskScheduler'), path: '/settings/tasks' },
			{ label: t('settings.modelServices.llmModel') },
		];
	}
	if (location.pathname === '/settings/voice/tools') {
		return [
			{ label: t('settings.tabs.voice'), path: '/settings/voice' },
			{ label: t('settings.modelServices.tools') },
		];
	}
	if (location.pathname === '/settings/tasks/history') {
		return [
			{ label: t('settings.tabs.taskScheduler'), path: '/settings/tasks' },
			{ label: t('settings.cron.history.pageTitle') },
		];
	}
	if (location.pathname === '/settings/tasks/inbox') {
		return [
			{ label: t('settings.tabs.taskScheduler'), path: '/settings/tasks' },
			{ label: t('settings.cron.inbox.pageTitle') },
		];
	}
	if (location.pathname === '/settings/tasks/tools') {
		return [
			{ label: t('settings.tabs.taskScheduler'), path: '/settings/tasks' },
			{ label: t('settings.modelServices.tools') },
		];
	}
	const assistantSubpageLabelKey = ASSISTANT_SUBPAGE_LABEL_KEYS[location.pathname];
	if (assistantSubpageLabelKey) {
		const assistantItem = SETTINGS_MODEL_SERVICE_ITEMS.find((item) => item.id === 'assistant');
		return [
			{
				label: assistantItem ? t(assistantItem.labelKey) : t('settings.modelServices.chatName'),
				path: '/settings/agent',
			},
			{ label: t(assistantSubpageLabelKey) },
		];
	}

	const serviceItem = SETTINGS_MODEL_SERVICE_ITEMS.find((item) => item.path === location.pathname);
	if (serviceItem) return [{ label: t(serviceItem.labelKey) }];
	if (modelDetailMatch)
		return [
			{ label: t('settings.tabs.models'), path: '/settings/models' },
			{ label: modelDetailMatch.params.modelId ?? '' },
		];

	if (mcpDetailMatch) {
		return [
			{ label: t('settings.tabs.mcp'), path: '/settings/mcp' },
			{ label: mcpDetailMatch.params.mcpServerId ?? '' },
		];
	}

	if (pluginDetailMatch) {
		const { kind, providerId, entryId } = pluginDetailMatch.params;
		const catalog =
			kind === 'mcp'
				? mcps()
				: kind === 'database'
					? vectorDatabases()
					: kind === 'storage'
						? storages()
						: [];
		const plugin = catalog.find(
			(entry) => entry.provider.id === providerId && entry.id === entryId
		);
		return [
			{ label: t('settings.tabs.plugins'), path: '/settings/plugins' },
			{ label: plugin?.name ?? formatAppLabel(entryId ?? '') },
		];
	}

	if (codingDetailMatch) {
		return [
			{ label: t('settings.coding.title'), path: '/settings/coding' },
			{ label: harnessLabel?.id === harnessId ? harnessLabel.label : formatAppLabel(harnessId) },
		];
	}

	if (pluginId) {
		return [
			{ label: t('settings.tabs.plugins'), path: '/settings/plugins' },
			{ label: pluginLabel?.id === pluginId ? pluginLabel.label : formatAppLabel(pluginId) },
		];
	}

	if (appDetailMatch) {
		return [
			{ label: t('settings.tabs.apps'), path: '/settings/apps' },
			{ label: appLabel?.id === appId ? appLabel.label : formatAppLabel(appId) },
		];
	}

	const current = SETTINGS_NAVIGATION.filter(
		(item) => location.pathname === item.path || location.pathname.startsWith(`${item.path}/`)
	).sort((a, b) => b.path.length - a.path.length)[0];
	if (!current) return [];

	const items: SettingsBreadcrumbItem[] = [{ label: t(current.labelKey) }];

	if (location.pathname.startsWith('/settings/tasks/') && location.pathname.endsWith('/detail')) {
		items[0] = { ...items[0], path: current.path };
		items.push({ label: t('settings.cron.detail.title') });
	}

	if (
		location.pathname === '/settings/tasks/new' ||
		(location.pathname.startsWith('/settings/tasks/') && location.pathname.endsWith('/edit'))
	) {
		items[0] = { ...items[0], path: current.path };
		items.push({
			label: t(
				location.pathname.endsWith('/edit')
					? 'settings.cron.form.editTitle'
					: 'settings.cron.form.newTitle'
			),
		});
	}

	if (location.pathname.startsWith('/settings/workspaces/')) {
		items[0] = { ...items[0], path: current.path };
		const workspace = workspaces.find((item) => item.id === location.pathname.split('/')[3]);
		items.push({
			label: workspace?.id === DEFAULT_WORKSPACE ? t('spaces.personal') : (workspace?.name ?? t('settings.workspaces.notFound')),
		});
	}

	if (location.pathname.startsWith('/settings/skills/skilldetails/')) {
		const skillId = decodeURIComponent(location.pathname.split('/').at(-1) ?? '');
		items[0] = { ...items[0], path: current.path };
		items.push({ label: formatAppLabel(skillId) });
	}

	if (
		location.pathname.startsWith('/settings/scripts/') ||
		location.pathname.startsWith('/settings/services/')
	) {
		items[0] = { ...items[0], path: current.path };
		items.push({
			label: formatAppLabel(
				location.pathname.split('/').slice(3).map(decodeURIComponent).join(' ')
			),
		});
	}

	if (location.pathname.startsWith('/settings/general/media/')) {
		const media = getSystemMedia(decodeURIComponent(location.pathname.split('/').at(-1) ?? ''));
		items[0] = { ...items[0], path: current.path };
		items.push({ label: media ? t(media.titleKey) : t('settings.tabs.general') });
	}

	if (location.pathname.startsWith('/settings/agent/')) {
		items.unshift({ label: t('settings.modelServices.chatName'), path: '/settings/agent' });
	}

	return items;
}
