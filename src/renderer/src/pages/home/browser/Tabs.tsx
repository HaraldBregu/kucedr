import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Globe, Loader2, Plus, VenetianMask, Volume2, VolumeX, X } from '@kucedr/icons';
import type { BrowserPaneTab, BrowserRoute } from '../../../../../shared/browser';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { blank } from './blank';
import { BrowserFrame } from './Frame';
import { ROUTE_LOOKS } from './routes';
import { SHORTCUTS } from '@shared/app_types';
import { useWindowState } from '@/components/app/navigationbar/hooks/useWindowState';
import { IS_MAC } from '@/lib/platform';

const DRAG = { WebkitAppRegion: 'drag' } as CSSProperties;
const NO_DRAG = { WebkitAppRegion: 'no-drag' } as CSSProperties;
const TAB_MIME = 'application/x-browser-tab';
const EDGE = 32;
const SCROLL_STEP = 12;

export function BrowserTabs({
	tabs,
	active,
	detached,
	onSelect,
	onClose,
	onNew,
	onMove,
	onMute,
	onMenu,
}: {
	readonly tabs: readonly BrowserPaneTab[];
	readonly active: string;
	readonly detached?: boolean;
	readonly onSelect: (targetId: string, focus?: boolean) => void;
	readonly onClose: (targetId: string) => void;
	readonly onNew: (route?: BrowserRoute) => void;
	readonly onMove: (targetId: string, index: number) => void;
	readonly onMute: (targetId: string) => void;
	readonly onMenu: (tab: BrowserPaneTab) => void;
}): ReactElement {
	const { t } = useTranslation();
	const { isFullScreen } = useWindowState();
	const list = useRef<HTMLDivElement>(null);
	const moved = useRef<string | null>(null);
	const [drop, setDrop] = useState<number | null>(null);
	useEffect(() => {
		list.current?.querySelector(`[data-tab="${active}"]`)?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
	}, [active, tabs.length]);
	useEffect(() => {
		if (!moved.current) return;
		list.current?.querySelector<HTMLElement>(`[data-tab="${moved.current}"] [role="tab"]`)?.focus();
		moved.current = null;
	}, [tabs]);
	const crowded = tabs.length > 5;
	const name = (tab: BrowserPaneTab): string =>
		blank(tab) ? t('settings.shortcuts.keys.browserNewTab') : tab.title || tab.url;

	return (
		<div className={cn('flex h-12 shrink-0 items-center gap-1 bg-muted px-2', detached && IS_MAC && !isFullScreen && 'pl-20')} style={DRAG}>
			<div
				ref={list}
				role="tablist"
				aria-label={t('browserPane.tab.list', 'Browser tabs')}
				style={NO_DRAG}
				className={cn(
					'flex min-w-0 items-center gap-1 overflow-x-auto transition-[padding] [scrollbar-width:none]',
					drop === tabs.length && 'pr-12'
				)}
				onWheel={(event) => {
					if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) event.currentTarget.scrollLeft += event.deltaY;
				}}
				onDragOver={(event) => {
					if (!event.dataTransfer.types.includes(TAB_MIME)) return;
					event.preventDefault();
					event.dataTransfer.dropEffect = 'move';
					const box = event.currentTarget.getBoundingClientRect();
					if (event.clientX < box.left + EDGE) event.currentTarget.scrollLeft -= SCROLL_STEP;
					else if (event.clientX > box.right - EDGE) event.currentTarget.scrollLeft += SCROLL_STEP;
					const items = [...event.currentTarget.querySelectorAll('[data-tab]')];
					const at = items.findIndex((item) => {
						const rect = item.getBoundingClientRect();
						return event.clientX < rect.left + rect.width / 2;
					});
					setDrop(at < 0 ? items.length : at);
				}}
				onDragLeave={(event) => {
					if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrop(null);
				}}
				onDrop={(event) => {
					const targetId = event.dataTransfer.getData(TAB_MIME);
					const slot = drop;
					setDrop(null);
					if (!targetId || slot === null) return;
					event.preventDefault();
					const from = tabs.findIndex((tab) => tab.targetId === targetId);
					onMove(targetId, from < slot ? slot - 1 : slot);
				}}
			>
				{tabs.map((tab, at) => {
					const selected = tab.targetId === active;
					const label = name(tab);
					const Sound = tab.muted ? VolumeX : tab.audible ? Volume2 : undefined;
					const look = tab.route === 'direct' ? undefined : ROUTE_LOOKS[tab.route];
					return (
						<div
							key={tab.targetId}
							data-tab={tab.targetId}
							draggable
							onDragStart={(event) => {
								event.dataTransfer.setData(TAB_MIME, tab.targetId);
								event.dataTransfer.effectAllowed = 'move';
							}}
							onDragEnd={() => setDrop(null)}
							onContextMenu={(event) => {
								event.preventDefault();
								onMenu(tab);
							}}
							className={cn(
								'group/tab flex h-8 items-center rounded-md border border-transparent text-xs transition-[margin]',
								tab.pinned ? 'w-9 shrink-0' : 'w-52 min-w-28 shrink',
								drop === at && 'ml-12',
								selected
									? 'border-border bg-background text-foreground dark:border-transparent dark:bg-accent'
									: 'bg-foreground/5 text-foreground/70 hover:bg-foreground/10 hover:text-foreground'
							)}
						>
							<button
								type="button"
								role="tab"
								aria-selected={selected}
								aria-keyshortcuts={SHORTCUTS.filter((shortcut) => shortcut.id === 'browserMoveTabLeft' || shortcut.id === 'browserMoveTabRight')
									.map((shortcut) => shortcut.tiptapKey.replace('Mod-', `${IS_MAC ? 'Meta' : 'Control'}+`).replaceAll('-', '+'))
									.join(' ')}
								title={look ? `${label} (${t('browserPane.routeTab', { route: t(look.label) })})` : label}
								className={cn(
									'flex h-full min-w-0 flex-1 items-center gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
									tab.pinned ? 'justify-center' : 'pl-3 pr-1'
								)}
								onClick={(event) => onSelect(tab.targetId, event.detail > 0 && !selected)}
								onAuxClick={(event) => {
									if (event.button === 1) onClose(tab.targetId);
								}}
								onKeyDown={(event) => {
									const shortcutId = SHORTCUTS.find((shortcut) => {
										if (shortcut.id !== 'browserMoveTabLeft' && shortcut.id !== 'browserMoveTabRight') return false;
										const direction = shortcut.id === 'browserMoveTabLeft' ? 'ArrowLeft' : 'ArrowRight';
										return event.key === direction && event.shiftKey && !event.altKey && (IS_MAC ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey);
									})?.id;
									const step = shortcutId === 'browserMoveTabLeft' ? -1 : shortcutId === 'browserMoveTabRight' ? 1 : 0;
									if (!step) return;
									event.preventDefault();
									const index = at + step;
									if (index < 0 || index >= tabs.length) return;
									moved.current = tab.targetId;
									onMove(tab.targetId, index);
								}}
							>
								{tab.loading ? (
									<Loader2 className="size-3.5 shrink-0 animate-spin" />
								) : tab.pinned && Sound ? (
									<Sound
										role="img"
										aria-label={t(tab.muted ? 'browserPane.tab.muted' : 'browserPane.tab.audible')}
										className="size-3.5 shrink-0"
									/>
								) : look ? (
									<look.icon aria-label={t('browserPane.routeTab', { route: t(look.label) })} className="size-3.5 shrink-0" />
								) : tab.icon ? (
									<img src={tab.icon} alt="" className="size-3.5 shrink-0 rounded-sm" />
								) : (
									<Globe className="size-3.5 shrink-0" />
								)}
								<span className={tab.pinned ? 'sr-only' : 'truncate'}>{label}</span>
							</button>
							{!tab.pinned && Sound ? (
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									aria-label={t(tab.muted ? 'browserPane.tab.unmute' : 'browserPane.tab.mute')}
									title={t(tab.muted ? 'browserPane.tab.unmute' : 'browserPane.tab.mute')}
									className="size-5 shrink-0 rounded-full"
									onClick={() => onMute(tab.targetId)}
								>
									<Sound />
								</Button>
							) : null}
							{tab.pinned ? null : (
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									aria-label={t('browserPane.tab.close', { name: label, defaultValue: 'Close {{name}}' })}
									title={t('settings.shortcuts.keys.browserCloseTab', 'Close tab')}
									className={cn(
										'mr-1.5 size-5 shrink-0 rounded-full',
										!selected && 'hidden group-focus-within/tab:inline-flex group-hover/tab:inline-flex'
									)}
									onClick={() => onClose(tab.targetId)}
								>
									<X />
								</Button>
							)}
						</div>
					);
				})}
			</div>
			<Button
				type="button"
				variant="ghost"
				size="icon-xs"
				aria-label={t('settings.shortcuts.keys.browserNewTab', 'New tab')}
				title={t('settings.shortcuts.keys.browserNewTab', 'New tab')}
				style={NO_DRAG}
				className="size-6 shrink-0 rounded-full"
				onClick={() => onNew()}
			>
				<Plus />
			</Button>
			<Button
				type="button"
				variant="ghost"
				size="icon-xs"
				aria-label={t('browserPane.newRouted')}
				aria-haspopup="menu"
				title={t('browserPane.newRouted')}
				style={NO_DRAG}
				className="size-6 shrink-0 rounded-full"
				onClick={() =>
					void window.win
						.showContextMenu([
							{ id: 'direct', label: t('browserPane.newDirect') },
							{ id: 'private', label: t('browserPane.newPrivate') },
							{ id: 'tor', label: t('browserPane.newTor') },
							{ id: 'proxy', label: t('browserPane.newProxy') },
							{ id: 'vpn', label: t('browserPane.newVpn') },
						])
						.then((route) => {
							if (route === 'direct' || route === 'private' || route === 'tor' || route === 'proxy' || route === 'vpn') onNew(route);
						})
				}
			>
				<VenetianMask />
			</Button>
			{crowded ? (
				<Button
					type="button"
					variant="ghost"
					size="icon-xs"
					aria-label={t('browserPane.tab.all', 'All tabs')}
					title={t('browserPane.tab.all', 'All tabs')}
					style={NO_DRAG}
					className="ml-auto size-6 shrink-0 rounded-full"
					onClick={() =>
						void window.win
							.showContextMenu(
								tabs.map((tab) => ({
									id: tab.targetId,
									label: name(tab).slice(0, 80),
								}))
							)
							.then((targetId) => {
								if (targetId) onSelect(targetId);
							})
					}
				>
					<ChevronDown />
				</Button>
			) : null}
			{detached && !IS_MAC ? <BrowserFrame className={crowded ? undefined : 'ml-auto'} /> : null}
		</div>
	);
}
