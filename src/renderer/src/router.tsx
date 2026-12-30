import React, { Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from 'react';
import {
	Navigate,
	Outlet,
	UNSAFE_LocationContext,
	createHashRouter,
	matchPath,
	useLocation,
	useNavigate,
	useNavigationType,
	useParams,
	type RouteObject,
} from 'react-router-dom';
import { ErrorBoundary, RouteErrorElement } from './components/app/base/ErrorBoundary';
import {
	HomePageLoadingSkeleton,
	PageLoadingSkeleton,
	WorkspacePageLoadingSkeleton,
} from './components/app/base/PageLoadingSkeleton';
import { NavigationBar } from './components/app/navigationbar/NavigationBar';
import { Layout as SettingsLayout } from './pages/settings';
import { SettingsPageSkeleton } from './pages/settings/components';
import { SETTINGS_MODEL_SERVICE_ITEMS } from './pages/settings/navigation';
import { CommandMenu, PageTransition } from './experience';
import { ChatModeContext, type ChatMode } from './contexts/chat-mode';
import { CommandMenuProvider } from './contexts/command-menu';
import {
	ChatSessionContext,
	persistChatSessionId,
	readPersistedChatSessionId,
} from './contexts/chat-session';
import { cn } from './lib/utils';
import HomePage from './pages/home/Page';
import { useShells } from './pages/home/terminal/context';
import { openBrowser } from './pages/home/browser/open';
import { revealBrowser } from './pages/home/browser/reveal';
import StartPage from './pages/start/StartPage';
import { StartupGate } from './auth/Gate';
import { OpenRoute } from './OpenRoute';
import { active } from './spaces/active';
import { SpacesGate } from './spaces/Gate';
import { openChat } from './chat/open';
import { isChatPath } from './chat/path';
import { useChatRoute } from './chat/route';
import { APP_EVENTS } from '@/lib/events';
import { IS_MAC } from '@/lib/platform';

const MemoryPage = lazy(() => import('./pages/settings/pages/memory/Page'));
const WorkspacePage = lazy(() => import('./pages/workspace/Page'));
const BrowserSettingsPage = lazy(() => import('./pages/settings/pages/browser/Page'));
const BrowserPasswordsPage = lazy(() => import('./pages/settings/pages/browser/passwords/Page'));
const BrowserAddressesPage = lazy(() => import('./pages/settings/pages/browser/addresses/Page'));
const BrowserBookmarksPage = lazy(() => import('./pages/settings/pages/browser/bookmarks/Page'));
const BrowserHistoryPage = lazy(() => import('./pages/settings/pages/browser/history/Page'));
const PrivacyPage = lazy(() => import('./pages/settings/pages/privacy/Page'));
const UsagePage = lazy(() => import('./pages/settings/pages/usage/Page'));
const BoardPage = lazy(() => import('./pages/settings/pages/board/Page'));
const AccountPage = lazy(() => import('./pages/settings/pages/account/Page'));
const CloudPage = lazy(() => import('./pages/settings/pages/cloud/Page'));
const TasksPage = lazy(() => import('./pages/settings/pages/tasks/Page'));
const TaskDetailsPage = lazy(() => import('./pages/settings/pages/tasks/detail/Page'));
const TaskEditPage = lazy(() => import('./pages/settings/pages/tasks/edit/Page'));
const TaskInboxPage = lazy(() => import('./pages/settings/pages/tasks/inbox/Page'));
const GeneralPage = lazy(() => import('./pages/settings/pages/general/Page'));
const GeneralMediaDetailPage = lazy(() => import('./pages/settings/pages/general/media/Page'));
const PluginsPage = lazy(() => import('./pages/settings/pages/plugins/Page'));
const ModelsPage = lazy(() => import('./pages/settings/pages/models/Page'));
const ModelDetail = lazy(() => import('./pages/settings/pages/models/Detail'));
const PluginDetailPage = lazy(() => import('./pages/settings/pages/plugins/Detail'));
const PluginPage = lazy(() => import('./pages/settings/pages/plugins/Plugin'));
const PluginMarketplacePage = lazy(() => import('./pages/settings/pages/plugins/Marketplace'));
const SkillsPage = lazy(() => import('./pages/settings/pages/skills/Page'));
const SkillDetailsPage = lazy(() => import('./pages/settings/pages/skills/details/Page'));
const McpPage = lazy(() => import('./pages/settings/pages/mcp/Page'));
const ProvidersPage = lazy(() => import('./pages/settings/pages/providers/Page'));
const McpDetailsPage = lazy(() => import('./pages/settings/pages/mcp/details/Page'));
const KnowledgePage = lazy(() => import('./pages/settings/pages/knowledge/Page'));
const SkippedPage = lazy(() => import('./pages/settings/pages/knowledge/skipped/Page'));
const PermissionsPage = lazy(() => import('./pages/settings/pages/permissions/Page'));
const CodingSettingsPage = lazy(() => import('./pages/settings/pages/coding/Page'));
const CodingDetailPage = lazy(() => import('./pages/settings/pages/coding/Detail'));
const MessagingSettingsPage = lazy(() => import('./pages/settings/pages/messaging/Page'));
const ChannelsSettingsPage = lazy(() => import('./pages/settings/pages/channels/Page'));
const AssistantPage = lazy(() => import('./pages/settings/pages/assistant/Page'));
const EditorPage = lazy(() => import('./pages/settings/pages/editor/Page'));
const ShortcutsPage = lazy(() => import('./pages/settings/pages/shortcuts/Page'));
const VoicePage = lazy(() => import('./pages/settings/pages/voice/Page'));
const ToolsPage = lazy(() => import('./pages/settings/pages/assistant/tools/Page'));
const McpToolsPage = lazy(() => import('./pages/settings/pages/assistant/mcptools/Page'));
const ChatHistoryPage = lazy(() => import('./pages/settings/pages/assistant/chathistory/Page'));
const TaskLlmPage = lazy(() => import('./pages/settings/pages/tasks/llm/Page'));
const MemoryModelPage = lazy(() => import('./pages/settings/pages/memory/model/Page'));
const VoiceModelPage = lazy(() => import('./pages/settings/pages/voice/model/Page'));
const LlmPage = lazy(() => import('./pages/settings/pages/assistant/llm/Page'));
const CompactionPage = lazy(() => import('./pages/settings/pages/assistant/compaction/Page'));
const MediaModelPage = lazy(() => import('./pages/settings/pages/assistant/mediamodel/Page'));
const AppsPage = lazy(() => import('./pages/settings/pages/apps/Page'));
const AppDetailsPage = lazy(() => import('./pages/settings/pages/apps/details/Page'));
const WorkspacesPage = lazy(() => import('./pages/settings/pages/workspaces/Page'));
const WorkspaceDetailsPage = lazy(() => import('./pages/settings/pages/workspaces/details/Page'));
const ScriptsPage = lazy(() => import('./pages/settings/pages/scripts/Page'));
const ScriptDetailsPage = lazy(() => import('./pages/settings/pages/scripts/details/Page'));
const ServicesPage = lazy(() => import('./pages/settings/pages/services/Page'));
const ServiceDetailsPage = lazy(() => import('./pages/settings/pages/services/details/Page'));

function ModelServiceLegacyRedirect(): React.JSX.Element {
	const location = useLocation();
	const { serviceId } = useParams();
	const decoded = decodeURIComponent(serviceId ?? '');
	const normalized = decoded === 'kucedr' || decoded === 'main' ? 'assistant' : decoded;
	const item = SETTINGS_MODEL_SERVICE_ITEMS.find((entry) => entry.id === normalized);
	if (!item) return <Navigate to="/settings/general" replace />;
	const isChatHistory = location.pathname.endsWith('/chathistory');
	return <Navigate to={isChatHistory ? `${item.path}/chathistory` : item.path} replace />;
}

function AppDetailsLegacyRedirect(): React.JSX.Element {
	const { appId } = useParams();
	return <Navigate to={`/settings/apps/${appId ?? ''}`} replace />;
}

function AgentRouteLegacyRedirect({
	section,
	target,
}: {
	readonly section: string;
	readonly target: string;
}): React.JSX.Element {
	const location = useLocation();
	const source = `/settings/agent/${section}`;
	return (
		<Navigate
			to={`${target}${location.pathname.slice(source.length)}${location.search}${location.hash}`}
			replace
		/>
	);
}

function RouteWrapper({
	children,
	fallback = <PageLoadingSkeleton />,
}: {
	readonly children: ReactNode;
	readonly fallback?: ReactNode;
}): React.JSX.Element {
	return (
		<ErrorBoundary level="route">
			<Suspense fallback={fallback}>{children}</Suspense>
		</ErrorBoundary>
	);
}

function SettingsRouteWrapper({ children }: { readonly children: ReactNode }): React.JSX.Element {
	const location = useLocation();
	const navigate = useNavigate();
	useEffect(() => {
		const targetId = (location.state as { settingsTargetId?: string } | null)?.settingsTargetId;
		if (!targetId) return;
		let attempts = 0;
		let frame = 0;
		const focusTarget = (): void => {
			const target = document.getElementById(targetId);
			if (target) {
				target.scrollIntoView({ behavior: 'smooth', block: 'center' });
				target.focus({ preventScroll: true });
				target.classList.add('settings-command-highlight');
				window.setTimeout(() => target.classList.remove('settings-command-highlight'), 1600);
				navigate(location.pathname, { replace: true, state: null });
				return;
			}
			if (attempts++ < 60) frame = window.requestAnimationFrame(focusTarget);
		};
		frame = window.requestAnimationFrame(focusTarget);
		return () => window.cancelAnimationFrame(frame);
	}, [location.pathname, location.state, navigate]);
	return (
		<ErrorBoundary level="route">
			<Suspense fallback={<SettingsPageSkeleton />}>{children}</Suspense>
		</ErrorBoundary>
	);
}

let startChecked = false;

function RootRouteComponent(): React.JSX.Element {
	const location = useLocation();
	const navigationType = useNavigationType();
	const [chatMode, setChatMode] = useState<ChatMode>('chat');
	const [chatSessionId, setChatSessionId] = useState<string>(readPersistedChatSessionId);
	const [chatSessionTitle, setChatSessionTitle] = useState<string>();
	const [chatSessionTitleSessionId, setChatSessionTitleSessionId] = useState<string>();
	const [commandMenuOpen, setCommandMenuOpen] = useState(false);

	const isHome = isChatPath(location.pathname);
	const isWorkspace = location.pathname === '/workspace';
	const isSettings = location.pathname.startsWith('/settings');
	const hasSidebar =
		isHome ||
		isWorkspace ||
		isSettings ||
		location.pathname === '/library' ||
		location.pathname.startsWith('/tasks') ||
		location.pathname.startsWith('/channels') ||
		location.pathname === '/code' ||
		location.pathname.startsWith('/code/');
	const [background, setBackground] = useState(location);
	if (!isSettings && background !== location) setBackground(location);
	const page = isSettings ? background : location;
	const navigate = useNavigate();
	const selectSession = useCallback((sessionId: string): void => {
		setChatSessionId(sessionId);
		setChatSessionTitle(undefined);
		setChatSessionTitleSessionId(undefined);
		persistChatSessionId(sessionId);
	}, []);
	useChatRoute(page, chatSessionId, (sessionId) => {
		setChatSessionId(sessionId);
		if (chatSessionTitleSessionId === sessionId) return;
		setChatSessionTitle(undefined);
		setChatSessionTitleSessionId(undefined);
	});
	useEffect(() => {
		openChat.id = chatSessionId;
		persistChatSessionId(chatSessionId);
	}, [chatSessionId]);
	useEffect(() => {
		if (startChecked) return;
		startChecked = true;
		const open = readPersistedChatSessionId();
		void window.agent
			.getSessionSnapshot(open)
			.then(({ channel }) => {
				if (channel && readPersistedChatSessionId() === open) selectSession(crypto.randomUUID());
			})
			.catch(() => undefined);
	}, [selectSession]);
	useEffect(() => {
		// A web link clicked in the app opens in its browser: beside the chat, task or channel page, or on the chat page from
		// the files and library pages. Settings and the start pages leave it to the system browser.
		if (!hasSidebar || isSettings) return;
		const open = (event: Event): void => {
			const url = (event as CustomEvent<string>).detail;
			event.preventDefault();
			if (isWorkspace) {
				revealBrowser();
				navigate('/home');
				void openBrowser(chatSessionId, url).catch(() => undefined);
				return;
			}
			if (location.pathname === '/library') navigate('/home');
			window.dispatchEvent(new CustomEvent(APP_EVENTS.showBrowser, { detail: url, cancelable: true }));
		};
		window.addEventListener(APP_EVENTS.openLink, open);
		return () => window.removeEventListener(APP_EVENTS.openLink, open);
	}, [hasSidebar, isSettings, isWorkspace, location.pathname, navigate, chatSessionId]);
	const { open: terminalOpen } = useShells();
	const [channelChat, setChannelChat] = useState<string | null>(null);
	useEffect(() => {
		const view = (event: Event): void => setChannelChat((event as CustomEvent<string | null>).detail);
		window.addEventListener(APP_EVENTS.channelChat, view);
		return () => window.removeEventListener(APP_EVENTS.channelChat, view);
	}, []);
	// A task's page shows the run open in it, else the task itself, which stands for its runs that have no chat.
	const task = matchPath('/tasks/:taskId/:sessionId?', location.pathname)?.params;
	const taskSettings = matchPath('/settings/tasks/:taskId/detail', location.pathname)?.params;
	const pageSessionId = isHome ? (terminalOpen ? undefined : chatSessionId) : (task?.sessionId ?? task?.taskId);
	const visibleSessionId = (isSettings ? taskSettings?.taskId : (channelChat ?? pageSessionId)) ?? null;
	useEffect(() => {
		void window.agent.viewSession(visibleSessionId).catch(() => undefined);
	}, [visibleSessionId]);
	useEffect(
		() =>
			window.agent.onOpenSession(({ sessionId, workspaceId }) => {
				if (workspaceId !== active.id) return;
				navigate('/home', { state: { chat: sessionId } });
				window.dispatchEvent(new Event(APP_EVENTS.showChat));
			}),
		[navigate]
	);
	return (
		<CommandMenuProvider value={{ open: () => setCommandMenuOpen(true) }}>
			<ChatModeContext.Provider value={{ mode: chatMode, setMode: setChatMode }}>
				<ChatSessionContext.Provider
					value={{
						sessionId: chatSessionId,
						sessionTitle: chatSessionTitle,
						sessionTitleSessionId: chatSessionTitleSessionId,
						setSessionTitle: (title, sessionId) => {
							setChatSessionTitle(title);
							setChatSessionTitleSessionId(sessionId);
						},
						setSessionId: selectSession,
					}}
				>
					<div
						className={cn(
							'app-translucent-window flex h-screen flex-col overflow-hidden bg-background text-foreground',
							hasSidebar && IS_MAC && 'app-sidebar-window'
						)}
					>
						{!hasSidebar && location.pathname !== '/start' && (
							<NavigationBar showWorkspace={false} />
						)}
						<div className="min-h-0 flex-1 overflow-hidden">
							{hasSidebar ? (
								<>
									<UNSAFE_LocationContext.Provider value={{ location: page, navigationType }}>
										{page.pathname === '/workspace' ? (
											<RouteWrapper key="workspace" fallback={<WorkspacePageLoadingSkeleton />}>
												<WorkspacePage />
											</RouteWrapper>
										) : (
											<RouteWrapper key="home" fallback={<HomePageLoadingSkeleton />}>
												<HomePage />
											</RouteWrapper>
										)}
									</UNSAFE_LocationContext.Provider>
									<Outlet context={page.pathname.startsWith('/settings') ? '/home' : page} />
								</>
							) : (
								<PageTransition>
									<Outlet />
								</PageTransition>
							)}
						</div>
						<CommandMenu open={commandMenuOpen} onOpenChange={setCommandMenuOpen} />
					</div>
				</ChatSessionContext.Provider>
			</ChatModeContext.Provider>
		</CommandMenuProvider>
	);
}

const routes: RouteObject[] = [
	{
		element: (
			<>
				<OpenRoute />
				<StartupGate>
					<SpacesGate>
						<RootRouteComponent />
					</SpacesGate>
				</StartupGate>
			</>
		),
		errorElement: (
			<div className="app-translucent-window flex h-screen flex-col text-foreground">
				<RouteErrorElement />
			</div>
		),
		children: [
			{
				path: 'auth',
				element: <Navigate to="/home" replace />,
			},
			{
				index: true,
				element: <Navigate to="/home" replace />,
			},
			{
				path: 'start',
				element: <StartPage />,
			},
			{
				path: 'setup',
				element: <Navigate to="/home" replace />,
			},
			{
				path: 'config',
				element: <Navigate to="/home" replace />,
			},
			{
				path: 'activity',
				element: <Navigate to="/home" replace />,
			},
			{
				path: 'home',
				element: null,
			},
			{
				path: 'bots/:botId/:sessionId',
				element: null,
			},
			{
				path: 'workspace',
				element: null,
			},
			{
				path: 'library',
				element: null,
			},
			{
				path: 'tasks/:taskId/:sessionId?',
				element: null,
			},
			{
				path: 'channels/:channelId',
				element: null,
			},
			{
				path: 'code/*',
				element: <Navigate to="/workspace" replace />,
			},
			{
				path: 'settings',
				element: (
					<RouteWrapper>
						<SettingsLayout />
					</RouteWrapper>
				),
				children: [
					{
						index: true,
						element: <Navigate to="/settings/general" replace />,
					},
					{
						path: 'account',
						element: (
							<SettingsRouteWrapper>
								<AccountPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'coding',
						element: (
							<SettingsRouteWrapper>
								<CodingSettingsPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'coding/:harnessId',
						element: (
							<SettingsRouteWrapper>
								<CodingDetailPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'workspace',
						element: <Navigate to="/workspace" replace />,
					},
					{
						path: 'shortcuts',
						element: (
							<SettingsRouteWrapper>
								<ShortcutsPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'editor',
						element: (
							<SettingsRouteWrapper>
								<EditorPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'privacy',
						element: (
							<SettingsRouteWrapper>
								<PrivacyPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'usage',
						element: (
							<SettingsRouteWrapper>
								<UsagePage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'board',
						element: (
							<SettingsRouteWrapper>
								<BoardPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'browser',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<BrowserSettingsPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'passwords',
								element: (
									<SettingsRouteWrapper>
										<BrowserPasswordsPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'addresses',
								element: (
									<SettingsRouteWrapper>
										<BrowserAddressesPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'bookmarks',
								element: (
									<SettingsRouteWrapper>
										<BrowserBookmarksPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'history',
								element: (
									<SettingsRouteWrapper>
										<BrowserHistoryPage />
									</SettingsRouteWrapper>
								),
							},
						],
					},
					{
						path: 'storage',
						element: <Navigate to="/settings/cloud" replace />,
					},
					{
						path: 'cloud',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<CloudPage />
									</SettingsRouteWrapper>
								),
							},
						],
					},
					{
						path: 'general',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<GeneralPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'media/:mediaId',
								element: (
									<SettingsRouteWrapper>
										<GeneralMediaDetailPage />
									</SettingsRouteWrapper>
								),
							},
						],
					},
					{
						path: 'models',
						element: (
							<SettingsRouteWrapper>
								<ModelsPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'models/:type/:providerId/:modelId',
						element: (
							<SettingsRouteWrapper>
								<ModelDetail />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'plugins',
						element: (
							<SettingsRouteWrapper>
								<PluginsPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'plugins/marketplace/:pluginId',
						element: (
							<SettingsRouteWrapper>
								<PluginMarketplacePage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'plugins/:pluginId',
						element: (
							<SettingsRouteWrapper>
								<PluginPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'plugins/:kind/:providerId/:entryId',
						element: (
							<SettingsRouteWrapper>
								<PluginDetailPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'services',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<ServicesPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: ':providerId/:serviceId',
								element: (
									<SettingsRouteWrapper>
										<ServiceDetailsPage />
									</SettingsRouteWrapper>
								),
							},
						],
					},
					{
						path: 'knowledge',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<KnowledgePage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'skipped',
								element: (
									<SettingsRouteWrapper>
										<SkippedPage />
									</SettingsRouteWrapper>
								),
							},
						],
					},
					{
						path: 'knowledge-base',
						element: <Navigate to="/settings/knowledge" replace />,
					},
					{
						path: 'skills',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<SkillsPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'skilldetails/:skillId',
								element: (
									<SettingsRouteWrapper>
										<SkillDetailsPage />
									</SettingsRouteWrapper>
								),
							},
						],
					},
					{
						path: 'providers',
						element: (
							<SettingsRouteWrapper>
								<ProvidersPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'mcp',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<McpPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: ':mcpServerId',
								element: (
									<SettingsRouteWrapper>
										<McpDetailsPage />
									</SettingsRouteWrapper>
								),
							},
						],
					},
					{
						path: 'memory',
						element: (
							<SettingsRouteWrapper>
								<MemoryPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'voice',
						element: (
							<SettingsRouteWrapper>
								<VoicePage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'memory/model',
						element: (
							<SettingsRouteWrapper>
								<MemoryModelPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'voice/model',
						element: (
							<SettingsRouteWrapper>
								<VoiceModelPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'voice/history',
						element: (
							<SettingsRouteWrapper>
								<ChatHistoryPage category="voice" />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'voice/tools',
						element: (
							<SettingsRouteWrapper>
								<ToolsPage profile="voice" />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'voice/permissions',
						element: <Navigate to="/settings/agent/permissions" replace />,
					},
					{
						path: 'messaging',
						element: (
							<SettingsRouteWrapper>
								<MessagingSettingsPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'channels',
						element: (
							<SettingsRouteWrapper>
								<ChannelsSettingsPage />
							</SettingsRouteWrapper>
						),
					},
					{
						path: 'tasks',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<TasksPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'llm',
								element: (
									<SettingsRouteWrapper>
										<TaskLlmPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: ':taskId/detail',
								element: (
									<SettingsRouteWrapper>
										<TaskDetailsPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'new',
								element: (
									<SettingsRouteWrapper>
										<TaskEditPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: ':taskId/edit',
								element: (
									<SettingsRouteWrapper>
										<TaskEditPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'history',
								element: (
									<SettingsRouteWrapper>
										<ChatHistoryPage category="task" />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'inbox',
								element: (
									<SettingsRouteWrapper>
										<TaskInboxPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'tools',
								element: (
									<SettingsRouteWrapper>
										<ToolsPage profile="tasks" />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'permissions',
								element: <Navigate to="/settings/agent/permissions" replace />,
							},
						],
					},
					{
						path: 'agent',
						children: [
							{
								path: 'tools',
								element: (
									<SettingsRouteWrapper>
										<ToolsPage profile="chat" />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'mcp-tools',
								element: (
									<SettingsRouteWrapper>
										<McpToolsPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'skills/*',
								element: <AgentRouteLegacyRedirect section="skills" target="/settings/skills" />,
							},
							{
								path: 'tasks/*',
								element: <AgentRouteLegacyRedirect section="tasks" target="/settings/tasks" />,
							},
							{
								path: 'mcp/*',
								element: <AgentRouteLegacyRedirect section="mcp" target="/settings/mcp" />,
							},
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<AssistantPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'chathistory',
								element: (
									<SettingsRouteWrapper>
										<ChatHistoryPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'llm',
								element: (
									<SettingsRouteWrapper>
										<LlmPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'compaction',
								element: (
									<SettingsRouteWrapper>
										<CompactionPage />
									</SettingsRouteWrapper>
								),
							},
							...(['voice', 'music', 'image', 'video'] as const).map((kind) => ({
								path: kind,
								element: (
									<SettingsRouteWrapper>
										<MediaModelPage key={kind} kind={kind} />
									</SettingsRouteWrapper>
								),
							})),
							{
								path: 'rag',
								element: <Navigate to="/settings/knowledge" replace />,
							},
							{
								path: 'knowledge-base',
								element: <Navigate to="/settings/knowledge" replace />,
							},
							{
								path: 'permissions',
								element: (
									<SettingsRouteWrapper>
										<PermissionsPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'policies',
								element: <Navigate to="/settings/agent/permissions" replace />,
							},
						],
					},
					{
						path: 'transcribe',
						element: <Navigate to="/settings/agent" replace />,
					},
					{
						path: 'speech-to-text',
						element: <Navigate to="/settings/agent" replace />,
					},
					{
						path: 'apps',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<AppsPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: ':appId',
								element: (
									<SettingsRouteWrapper>
										<AppDetailsPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: 'appdetails/:appId',
								element: <AppDetailsLegacyRedirect />,
							},
						],
					},
					{
						path: 'workspaces',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<WorkspacesPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: ':workspaceId',
								element: (
									<SettingsRouteWrapper>
										<WorkspaceDetailsPage />
									</SettingsRouteWrapper>
								),
							},
						],
					},
					{
						path: 'scripts',
						children: [
							{
								index: true,
								element: (
									<SettingsRouteWrapper>
										<ScriptsPage />
									</SettingsRouteWrapper>
								),
							},
							{
								path: ':scriptName',
								element: (
									<SettingsRouteWrapper>
										<ScriptDetailsPage />
									</SettingsRouteWrapper>
								),
							},
						],
					},
					{
						path: 'model-services/:serviceId/details/*',
						element: <ModelServiceLegacyRedirect />,
					},
					{
						path: '*',
						loader: () => {
							throw new Response('Not Found', { status: 404, statusText: 'Not Found' });
						},
					},
				],
			},
			{
				path: '*',
				loader: () => {
					throw new Response('Not Found', { status: 404, statusText: 'Not Found' });
				},
			},
		],
	},
];

export const router = createHashRouter(routes);

let pathname = router.state.location.pathname;
router.subscribe(({ location }) => {
	if (location.pathname === pathname) return;
	if (pathname.startsWith('/settings')) (document.activeElement as HTMLElement | null)?.blur();
	pathname = location.pathname;
});
