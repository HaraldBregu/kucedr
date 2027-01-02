import { playSound } from '@/lib/sounds/play';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppWindow, FileText, Home, Library, Puzzle, Settings, type IconComponent } from '@kucedr/icons';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import {
	CommandDialog,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
	CommandSeparator,
	CommandShortcut,
} from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
	SETTINGS_DETAIL_ITEMS,
	SETTINGS_NAVIGATION,
	type SettingsDetailItem,
} from '@/pages/settings/navigation';
import { loadModelCatalog } from '@/pages/settings/pages/models/catalog';
import { useOpenApp } from '@/hooks/app';
import type { App } from '@shared/installed_app_types';
import type { CatalogModel } from '@shared/model_types';
import type { PluginInfo } from '@shared/plugin_types';
import { isChatPath } from '@/chat/path';
import { APP_EVENTS } from '@/lib/events';
import { useChatSession } from '@/contexts/chat-session';
import { openBrowser } from '@/pages/home/browser/open';
import { revealBrowser } from '@/pages/home/browser/reveal';

const CATEGORIES = ['all', 'files', 'plugins', 'apps', 'models', 'other'] as const;
type Category = (typeof CATEGORIES)[number];

interface AppRouteItem {
	readonly id: string;
	readonly label: string;
	readonly description?: string;
	readonly icon: IconComponent;
	readonly path: string;
	readonly targetId?: string;
	readonly searchValue: string;
	readonly keywords: string[];
}

interface StaticRouteDefinition {
	readonly id: string;
	readonly labelKey: string;
	readonly descriptionKey: string;
	readonly icon: IconComponent;
	readonly path: string;
	readonly keywords: string;
}

const MIN_SEARCH_LENGTH = 2;
const MAX_FILE_ITEMS = 50;

const WORD_SEPARATOR = /[\s/\\._:·-]+/;

function filterCommandItem(value: string, query: string, keywords?: string[]): number {
	const term = query.trim().toLowerCase();
	if (term.length < MIN_SEARCH_LENGTH) return 1;
	const [label = value, ...rest] = (keywords ?? []).map((keyword) => keyword.toLowerCase());
	if (label.startsWith(term)) return 1;
	const labelWords = label.split(WORD_SEPARATOR);
	if (labelWords.some((word) => word.startsWith(term))) return 0.8;
	if (label.includes(term)) return 0.6;
	const tokens = term.split(/\s+/);
	if (tokens.every((token) => labelWords.some((word) => word.startsWith(token)))) return 0.5;
	if (WORD_SEPARATOR.test(term) && rest.some((text) => text.includes(term))) return 0.4;
	const words = [...labelWords, ...rest.join(' ').split(WORD_SEPARATOR)];
	return tokens.every((token) => words.some((word) => word.startsWith(token))) ? 0.2 : 0;
}

const TOP_LEVEL_ROUTES: readonly StaticRouteDefinition[] = [
	{
		id: 'route-home',
		labelKey: 'command.routes.home.title',
		descriptionKey: 'command.routes.home.description',
		icon: Home,
		path: '/home',
		keywords: 'chat agent ai assistant kucedr',
	},
	{
		id: 'route-library',
		labelKey: 'library.title',
		descriptionKey: 'settings.library.description',
		icon: Library,
		path: '/library',
		keywords: 'files images documents uploads',
	},
	{
		id: 'route-settings',
		labelKey: 'command.routes.settings.title',
		descriptionKey: 'command.routes.settings.description',
		icon: Settings,
		path: '/settings/general',
		keywords: 'preferences configuration settings',
	},
] as const;

function createCommandItem({
	id,
	label,
	description,
	icon,
	path,
	targetId,
	keywords,
}: Omit<AppRouteItem, 'searchValue' | 'keywords'> & {
	readonly keywords?: string;
}): AppRouteItem {
	return {
		id,
		label,
		description,
		icon,
		path,
		targetId,
		keywords: [label, description ?? '', keywords ?? ''],
		searchValue: [label, description, keywords].filter(Boolean).join(' '),
	};
}

function getSettingsRouteIcon(path: string): IconComponent {
	return (
		SETTINGS_NAVIGATION.find((item) => path === item.path || path.startsWith(`${item.path}/`))
			?.icon ?? Settings
	);
}

function mapSettingsDetailItem(item: SettingsDetailItem, t: TFunction): AppRouteItem {
	return createCommandItem({
		id: `settings-detail-${item.path}-${item.labelKey}`,
		label: t(item.labelKey),
		description: item.descriptionKey ? t(item.descriptionKey) : undefined,
		icon: item.icon ?? getSettingsRouteIcon(item.path),
		path: item.path,
		targetId: item.targetId,
		keywords: item.keywords,
	});
}

function buildCommandItems(t: TFunction): {
	readonly visibleItems: AppRouteItem[];
	readonly searchOnlyItems: AppRouteItem[];
} {
	const settingsPagePaths = new Set(SETTINGS_NAVIGATION.map((item) => item.path));

	const routes = TOP_LEVEL_ROUTES.map((route) =>
		createCommandItem({
			id: route.id,
			label: t(route.labelKey),
			description: t(route.descriptionKey),
			icon: route.icon,
			path: route.path,
			keywords: route.keywords,
		})
	);

	const settingsRoutes = SETTINGS_NAVIGATION.filter((item) => !item.comingSoon).map((item) =>
		createCommandItem({
			id: `settings-route-${item.path}`,
			label: t(item.labelKey),
			description: t(item.descriptionKey),
			icon: item.icon,
			path: item.path,
		})
	);
	const deepSettingsItems = SETTINGS_DETAIL_ITEMS.filter(
		(item) => item.path.startsWith('/settings/') && !settingsPagePaths.has(item.path)
	).map((item) => mapSettingsDetailItem(item, t));
	const searchOnlyItems = SETTINGS_DETAIL_ITEMS.filter(
		(item) => item.path.startsWith('/settings/') && settingsPagePaths.has(item.path)
	).map((item) => mapSettingsDetailItem(item, t));

	return {
		visibleItems: [...routes, ...settingsRoutes, ...deepSettingsItems],
		searchOnlyItems,
	};
}

function CommandMenuItem({
	item,
	onSelect,
}: {
	readonly item: AppRouteItem;
	readonly onSelect: (path: string, targetId?: string) => void;
}): React.JSX.Element {
	const Icon = item.icon;

	return (
		<CommandItem
			value={item.searchValue}
			keywords={item.keywords}
			onSelect={() => onSelect(item.path, item.targetId)}
		>
			<Icon className="size-4" aria-hidden="true" />
			<span className="min-w-0 flex-1 truncate">{item.label}</span>
			<CommandShortcut className="hidden max-w-40 shrink-0 truncate font-mono text-xs sm:block">
				{item.path}
			</CommandShortcut>
		</CommandItem>
	);
}

function ImageMenuItem({
	title,
	description,
	icon,
	iconDark,
	fallbackIcon: FallbackIcon,
	folder,
	onSelect,
}: {
	readonly title: string;
	readonly description?: string;
	readonly icon?: string;
	readonly iconDark?: string;
	readonly fallbackIcon: IconComponent;
	readonly folder?: string;
	readonly onSelect: () => void;
}): React.JSX.Element {
	return (
		<CommandItem
			value={[title, description].filter(Boolean).join(' ')}
			keywords={[title, description ?? '']}
			onSelect={onSelect}
		>
			{icon ? (
				<>
					<img
						src={icon}
						alt=""
						className={cn('size-4 object-contain', iconDark && 'dark:hidden')}
					/>
					{iconDark ? (
						<img src={iconDark} alt="" className="hidden size-4 object-contain dark:block" />
					) : null}
				</>
			) : (
				<FallbackIcon className="size-4" aria-hidden="true" />
			)}
			<span className="min-w-0 flex-1 truncate">{title}</span>
			{folder ? (
				<CommandShortcut className="hidden max-w-40 shrink-0 truncate font-mono text-xs sm:block">
					{folder}
				</CommandShortcut>
			) : null}
		</CommandItem>
	);
}

interface CommandMenuProps {
	readonly open?: boolean;
	readonly onOpenChange?: (open: boolean) => void;
}

export function CommandMenu({
	open: controlledOpen,
	onOpenChange,
}: CommandMenuProps = {}): React.JSX.Element {
	const navigate = useNavigate();
	const location = useLocation();
	const { sessionId, setSessionId } = useChatSession();
	const { t } = useTranslation();
	const [internalOpen, setInternalOpen] = useState(false);
	const [search, setSearch] = useState('');
	const [category, setCategory] = useState<Category>('all');
	const [plugins, setPlugins] = useState<PluginInfo[]>([]);
	const [apps, setApps] = useState<App[]>([]);
	const [models, setModels] = useState<CatalogModel[]>([]);
	const [files, setFiles] = useState<WorkspaceTreeEntry[]>([]);
	const listRef = useRef<HTMLDivElement>(null);
	const { visibleItems, searchOnlyItems } = useMemo(() => buildCommandItems(t), [t]);
	const isSearching = search.trim().length >= MIN_SEARCH_LENGTH;
	const fileItems = useMemo(() => {
		if (!isSearching) return category === 'files' ? files.slice(0, MAX_FILE_ITEMS) : [];
		return files
			.map((file) => ({ file, score: filterCommandItem(file.name, search, [file.name, file.path]) }))
			.filter(({ score }) => score > 0)
			.sort((left, right) => right.score - left.score)
			.slice(0, MAX_FILE_ITEMS)
			.map(({ file }) => file);
	}, [category, files, isSearching, search]);
	const routeItems = visibleItems.slice(
		0,
		TOP_LEVEL_ROUTES.length + SETTINGS_NAVIGATION.filter((item) => !item.comingSoon).length
	);
	const otherItems = [
		...visibleItems.slice(routeItems.length),
		...(isSearching ? searchOnlyItems : []),
	];
	const searchEnabled =
		isChatPath(location.pathname) ||
		location.pathname.startsWith('/home/') ||
		location.pathname === '/workspace' ||
		location.pathname === '/library' ||
		location.pathname.startsWith('/tasks') ||
		location.pathname.startsWith('/channels') ||
		location.pathname === '/code' ||
		location.pathname.startsWith('/code/') ||
		location.pathname === '/settings' ||
		location.pathname.startsWith('/settings/');
	const open = controlledOpen ?? internalOpen;
	const setOpen = useCallback(
		(nextOpen: boolean) => {
			if (controlledOpen === undefined) setInternalOpen(nextOpen);
			onOpenChange?.(nextOpen);
		},
		[controlledOpen, onOpenChange]
	);

	// Filtered results re-render into the scroll container without resetting its
	// position, leaving top matches hidden above the viewport. Scroll to top on
	// every query change so results are always visible.
	useEffect(() => {
		listRef.current?.scrollTo({ top: 0 });
	}, [search]);

	useEffect(() => {
		if (!open) return;
		const close = (event: KeyboardEvent): void => {
			if (event.key !== 'Escape') return;
			event.stopPropagation();
			setOpen(false);
		};
		window.addEventListener('keydown', close, true);
		return () => window.removeEventListener('keydown', close, true);
	}, [open, setOpen]);

	const navigateTo = useCallback(
		(path: string, targetId?: string) => {
			setOpen(false);
			navigate(path, targetId ? { state: { settingsTargetId: targetId } } : undefined);
		},
		[navigate, setOpen]
	);

	const openApp = useOpenApp();

	useEffect(() => {
		if (!open) return;
		void window.plugins
			.list()
			.then(setPlugins)
			.catch(() => setPlugins([]));
		void window.apps
			.list()
			.then(setApps)
			.catch(() => setApps([]));
		void loadModelCatalog()
			.then(setModels)
			.catch(() => setModels([]));
		void window.agent
			.listWorkspaceFiles()
			.then((entries) => {
				const flat: WorkspaceTreeEntry[] = [];
				const walk = (items: WorkspaceTreeEntry[]): void => items.forEach((entry) => (entry.type === 'file' ? flat.push(entry) : walk(entry.children ?? [])));
				walk(entries);
				setFiles(flat);
			})
			.catch(() => setFiles([]));
	}, [open]);

	const sections = [
		{
			category: 'routes',
			items: routeItems.map((item) => (
				<CommandMenuItem key={item.id} item={item} onSelect={navigateTo} />
			)),
		},
		{
			category: 'files',
			items: fileItems.map((file) => (
				<ImageMenuItem
					key={`file:${file.path}`}
					title={file.name}
					description={file.path}
					fallbackIcon={FileText}
					folder={file.path.slice(0, -file.name.length)}
					onSelect={() => navigateTo(`/workspace?${new URLSearchParams({ file: file.path })}`)}
				/>
			)),
		},
		{
			category: 'plugins',
			items: plugins.map((plugin) => (
				<ImageMenuItem
					key={plugin.id}
					title={plugin.name}
					description={plugin.description}
					icon={plugin.icon}
					iconDark={plugin.iconDark}
					fallbackIcon={Puzzle}
					onSelect={() => navigateTo(`/settings/plugins/${plugin.id}`)}
				/>
			)),
		},
		{
			category: 'apps',
			items: apps.map((app) => (
				<ImageMenuItem
					key={app.id}
					title={app.title}
					description={app.description}
					icon={app.imageUrl}
					fallbackIcon={AppWindow}
					onSelect={() => {
						setOpen(false);
						void openApp(app);
					}}
				/>
			)),
		},
		{
			category: 'models',
			items: models.map((model) => (
				<ImageMenuItem
					key={`${model.provider.id}/${model.type}/${model.id}`}
					title={`${model.name} · ${model.provider.name}`}
					description={`${model.type} ${model.id}`}
					fallbackIcon={getSettingsRouteIcon('/settings/models')}
					onSelect={() =>
						navigateTo(
							`/settings/models/${encodeURIComponent(model.type)}/${encodeURIComponent(model.provider.id)}/${encodeURIComponent(model.id)}`
						)
					}
				/>
			)),
		},
		{
			category: 'other',
			items: otherItems.map((item) => (
				<CommandMenuItem key={item.id} item={item} onSelect={navigateTo} />
			)),
		},
	].filter(
		(section) => (category === 'all' || category === section.category) && section.items.length > 0
	);

	useEffect(() => {
		return window.app.onShortcut((shortcut) => {
			if (location.pathname === '/start') return;
			if (document.activeElement?.closest('[data-browser-pane="page"]') && (shortcut === 'commandMenu' || shortcut === 'chatHistory'))
				return;
			if (shortcut.startsWith('browser')) {
				if (!isChatPath(location.pathname) && location.pathname !== '/workspace' && !/^\/(tasks|channels)(\/|$)/.test(location.pathname)) {
					revealBrowser();
					navigateTo('/home');
				}
				if (document.querySelector('[data-browser-pane]')) return;
				const reopened =
					shortcut === 'browserReopenTab' ? window.browserPane.command({ command: 'reopen', focus: true }) : Promise.resolve();
				const detail = shortcut === 'browserNewTab' ? '' : undefined;
				void reopened
					.then(() =>
						window.dispatchEvent(new CustomEvent(APP_EVENTS.showBrowser, { detail, cancelable: true }))
							? openBrowser(sessionId, detail)
							: undefined
					)
					.catch(() => undefined);
			} else if (shortcut === 'commandMenu' && searchEnabled) {
				if (
					location.pathname === '/workspace' &&
					!open &&
					!window.dispatchEvent(new Event(APP_EVENTS.findInFile, { cancelable: true }))
				)
					return;
				playSound('navigate');
				setOpen(true);
			} else if (shortcut === 'settings') {
				playSound('navigate');
				navigateTo('/settings/general');
			} else if (shortcut === 'chatHistory') {
				playSound('navigate');
				navigateTo('/settings/agent/chathistory');
			} else if (shortcut === 'newChat' || shortcut === 'focusComposer' || shortcut === 'dictate') {
				if (shortcut !== 'dictate') playSound('navigate');
				const eventName = {
					newChat: APP_EVENTS.newChat,
					focusComposer: APP_EVENTS.focusComposer,
					dictate: APP_EVENTS.dictate,
				}[shortcut];
				if (!isChatPath(location.pathname)) {
					if (shortcut === 'newChat') setSessionId(crypto.randomUUID());
					setOpen(false);
					navigate('/home', {
						state: { event: shortcut === 'newChat' ? APP_EVENTS.focusChatInput : eventName },
					});
				} else {
					window.dispatchEvent(new Event(eventName));
					// The new chat gets an entry of its own in the history.
					if (shortcut === 'newChat') navigate('/home');
				}
			}
		});
	}, [location.pathname, navigate, navigateTo, open, searchEnabled, sessionId, setOpen, setSessionId]);

	return (
		<CommandDialog
			open={searchEnabled && open}
			onOpenChange={setOpen}
			label={t('command.label')}
			filter={filterCommandItem}
			loop
		>
			<CommandInput
				value={search}
				onValueChange={setSearch}
				onFocus={(event) => event.currentTarget.select()}
				placeholder={t('command.placeholder')}
			/>
			<Tabs
				value={category}
				onValueChange={(value) => setCategory(value as Category)}
				className="border-b px-2 py-1.5"
			>
				<TabsList className="bg-muted/50 group-data-horizontal/tabs:h-7 dark:bg-muted">
					{CATEGORIES.map((value) => (
						<TabsTrigger key={value} value={value} className="px-2 text-xs data-active:bg-popover">
							{t(`command.categories.${value}`)}
						</TabsTrigger>
					))}
				</TabsList>
			</Tabs>
			<CommandList ref={listRef}>
				{sections.length === 0 ? (
					<Empty className="border-0 py-6">
						<EmptyHeader>
							<EmptyDescription className="text-xs">
								{t(isSearching ? 'command.empty' : 'command.emptyCategory')}
							</EmptyDescription>
						</EmptyHeader>
					</Empty>
				) : (
					<CommandEmpty>{t('command.empty')}</CommandEmpty>
				)}
				{sections.map((section, index) => (
					<React.Fragment key={section.category}>
						{index > 0 ? <CommandSeparator /> : null}
						<CommandGroup heading={t(`command.categories.${section.category}`)}>
							{section.items}
						</CommandGroup>
					</React.Fragment>
				))}
			</CommandList>
		</CommandDialog>
	);
}
