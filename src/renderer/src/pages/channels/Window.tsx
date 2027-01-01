import { useEffect, useMemo, useState, type CSSProperties, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useDefaultLayout } from 'react-resizable-panels';
import { Plug, Plus, Radio, Settings } from '@kucedr/icons';
import type { ChannelsState } from '@shared/channel';
import { WindowControls } from '@/components/app/navigationbar/components/WindowControls';
import { useWindowState } from '@/components/app/navigationbar/hooks/useWindowState';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { SidebarFooter, SidebarMenuButton } from '@/components/ui/sidebar';
import { useZoom } from '@/hooks/zoom';
import { APP_EVENTS } from '@/lib/events';
import { IS_MAC } from '@/lib/platform';
import { cn } from '@/lib/utils';
import { SettingsEmptyState, SettingsNotice } from '@/pages/settings/components';
import { ChannelChat } from './Chat';
import { ChannelDetails } from './Details';

const drag = { WebkitAppRegion: 'drag' } as CSSProperties;
const still = { WebkitAppRegion: 'no-drag' } as CSSProperties;

// The channels window: every channel on the left, with the button that adds one, the picked one's settings in the middle, its chats on the right,
// each in a container whose width is dragged and kept.
export function ChannelsWindow(): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { isFullScreen, isMaximized } = useWindowState();
	useZoom();
	const [state, setState] = useState<ChannelsState>();
	const [picked, setPicked] = useState<string>();
	const [error, setError] = useState('');
	useEffect(() => {
		const load = (): void =>
			void window.app
				.channelsState()
				.then(setState)
				.catch((caught: unknown) => {
					setState((current) => current ?? { channels: [], bots: [] });
					setError(caught instanceof Error ? caught.message : String(caught));
				});
		load();
		return window.app.onChannelsChanged(load);
	}, []);
	// The chat shown here counts as seen, as on a channel's page.
	useEffect(() => {
		const view = (event: Event): void => void window.agent.viewSession((event as CustomEvent<string | null>).detail).catch(() => undefined);
		window.addEventListener(APP_EVENTS.channelChat, view);
		return () => window.removeEventListener(APP_EVENTS.channelChat, view);
	}, []);

	const run = (action: () => Promise<ChannelsState | void>): void => {
		setError('');
		void action()
			.then((next) => next && setState(next))
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
	};
	const channels = state?.channels ?? [];
	const selected = channels.find((channel) => channel.id === picked) ?? channels[0];
	const shown = Boolean(selected && state);
	const panelIds = useMemo(() => ['channels-list', ...(shown ? ['channels-settings', 'channels-chat'] : ['channels-empty'])], [shown]);
	const layout = useDefaultLayout({ id: 'channels-window', onlySaveAfterUserInteractions: true, panelIds });
	// A chat app's first channel comes with its plugin; each one added to it is a new account of that chat app, for a bot.
	const add = (plugin: string): void =>
		run(async () => {
			const next = await window.app.channelsAdd(plugin);
			setPicked(next.channels.find((channel) => !channels.some((old) => old.id === channel.id))?.id);
			return next;
		});
	const controls = !IS_MAC && (
		<div className="ml-auto h-full">
			<WindowControls isMaximized={isMaximized} />
		</div>
	);

	return (
		<div className="app-translucent-window app-sidebar-window h-screen overflow-clip text-foreground">
			<div data-slot="split-pane-sidebar" data-state="expanded" className="h-full bg-sidebar text-sidebar-foreground">
				<ResizablePanelGroup orientation="horizontal" defaultLayout={layout.defaultLayout} onLayoutChanged={layout.onLayoutChanged}>
					<ResizablePanel id="channels-list" defaultSize={288} minSize={200} maxSize={420} groupResizeBehavior="preserve-pixel-size" className="min-w-0">
						<aside aria-label={t('settings.channels.title')} className="flex h-full flex-col">
							<header className={cn('flex h-12 shrink-0 items-center gap-2 pr-2', IS_MAC && !isFullScreen ? 'pl-20' : 'pl-4')} style={drag}>
								<h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{t('settings.channels.title')}</h1>
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											style={still}
											disabled={!channels.length}
											aria-label={t('settings.channels.new')}
											title={t('settings.channels.new')}
										>
											<Plus className="size-4" />
										</Button>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end" className="min-w-56">
										{channels
											.filter((channel) => channel.id === channel.plugin)
											.map((channel) => (
												<DropdownMenuItem key={channel.id} onSelect={() => add(channel.plugin)}>
													{t('settings.channels.another', { name: channel.title })}
												</DropdownMenuItem>
											))}
									</DropdownMenuContent>
								</DropdownMenu>
							</header>
							<ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-2">
								{channels.map((channel) => (
									<li key={channel.id}>
										<button
											type="button"
											aria-current={channel.id === selected?.id || undefined}
											className={cn(
												'flex w-full min-w-0 flex-col rounded-md px-2.5 py-1.5 text-left text-sm outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring',
												channel.id === selected?.id && 'bg-sidebar-accent text-sidebar-accent-foreground'
											)}
											onClick={() => setPicked(channel.id)}
										>
											<span className="truncate">{channel.title}</span>
											{channel.bot?.name || channel.account ? (
												<span className="truncate text-xs text-muted-foreground">{channel.bot?.name ?? channel.account}</span>
											) : null}
										</button>
									</li>
								))}
							</ul>
							<SidebarFooter className="shrink-0">
								<SidebarMenuButton type="button" onClick={() => navigate('/settings/plugins')}>
									<Plug className="size-4" />
									{t('settings.channels.browse')}
								</SidebarMenuButton>
								<SidebarMenuButton type="button" onClick={() => navigate('/settings/channels')}>
									<Settings className="size-4" />
									{t('settings.title')}
								</SidebarMenuButton>
							</SidebarFooter>
						</aside>
					</ResizablePanel>
					<ResizableHandle aria-label={t('settings.channels.resize')} className="bg-sidebar-border/60 hover:bg-ring" style={still} />
					{selected && state ? (
						<>
							<ResizablePanel id="channels-settings" minSize={360} className="min-w-0">
								<main className="flex h-full min-w-0 flex-col bg-background text-foreground">
									<header className="flex h-12 shrink-0 items-center border-b border-border/60 px-4 text-sm font-medium" style={drag}>
										{t('settings.title')}
									</header>
									<div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
										{error ? <SettingsNotice variant="destructive">{error}</SettingsNotice> : null}
										<ChannelDetails
											key={selected.id}
											channel={selected}
											state={state}
											name={selected.account ? `${selected.title} ${selected.account}` : selected.title}
											run={run}
											add={() => add(selected.plugin)}
										/>
									</div>
								</main>
							</ResizablePanel>
							<ResizableHandle aria-label={t('navigationBar.historyResize')} className="bg-sidebar-border/60 hover:bg-ring" style={still} />
							<ResizablePanel id="channels-chat" defaultSize="40%" minSize={320} className="min-w-0">
								<aside aria-label={t('settings.cron.history.title')} className="flex h-full min-w-0 flex-col bg-background text-foreground">
									<header className="flex h-12 shrink-0 items-center border-b border-border/60 pl-4 text-sm font-medium" style={drag}>
										{t('settings.cron.history.title')}
										{controls}
									</header>
									<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
										<ChannelChat channel={selected.id} />
									</div>
								</aside>
							</ResizablePanel>
						</>
					) : (
						<ResizablePanel id="channels-empty" className="min-w-0">
							<main className="flex h-full min-w-0 flex-col bg-background text-foreground">
								<header className="flex h-12 shrink-0 items-center" style={drag}>
									{controls}
								</header>
								{state ? (
									<div className="flex flex-1 flex-col items-center justify-center gap-2">
										{error ? <SettingsNotice variant="destructive">{error}</SettingsNotice> : null}
										<SettingsEmptyState icon={Radio} title={t('settings.channels.empty')} description={t('settings.channels.emptyDescription')}>
											<Button size="sm" onClick={() => navigate('/settings/plugins')}>
												{t('settings.channels.browse')}
											</Button>
										</SettingsEmptyState>
									</div>
								) : null}
							</main>
						</ResizablePanel>
					)}
				</ResizablePanelGroup>
			</div>
		</div>
	);
}
