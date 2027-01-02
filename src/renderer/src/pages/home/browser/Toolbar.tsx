import { useEffect, useRef, useState, type CSSProperties, type ReactElement, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
	AppWindow,
	ArrowLeft,
	ArrowRight,
	Download,
	EllipsisVertical,
	Globe,
	KeyRound,
	Lock,
	LockOpen,
	PanelRight,
	PanelRightClose,
	RotateCw,
	Search,
	ShieldAlert,
	Square,
	Star,
	X,
} from '@kucedr/icons';
import type {
	BrowserBlocked,
	BrowserDownload,
	BrowserPaneCommand,
	BrowserPaneOptions,
	BrowserPaneTab,
} from '../../../../../shared/browser';
import type { BrowserPlace } from '../../../../../shared/browser_import';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isRemoteUrl } from '@/lib/remote';
import { cn } from '@/lib/utils';
import { blank } from './blank';
import { choose } from './choose';
import { downloadChoices } from './downloads';
import { ROUTE_LOOKS } from './routes';
import { useVpn } from './vpn';

const DRAG = { WebkitAppRegion: 'drag' } as CSSProperties;
const NO_DRAG = { WebkitAppRegion: 'no-drag' } as CSSProperties;
const MENU_BLOCKED = 40;
const BLOCKED_REASONS: Record<BrowserBlocked['reason'], string> = {
	local: 'browserPane.blocked.local',
	secret: 'browserPane.blocked.secret',
	route: 'browserPane.blocked.route',
	download: 'browserPane.blocked.download',
	onion: 'browserPane.blocked.onion',
	tracker: 'browserPane.blocked.tracker',
	dangerous: 'browserPane.blocked.dangerous',
	popup: 'browserPane.blocked.popup',
};

export function BrowserToolbar({
	tab,
	downloads,
	field,
	saved,
	onCommand,
	onBookmark,
	onDownload,
	onMenu,
	onStopAgent,
	detached,
	onDetach,
	onClose,
	onSuggestionsOpen,
	onError,
}: {
	readonly tab: BrowserPaneTab;
	readonly downloads: readonly BrowserDownload[];
	readonly field: RefObject<HTMLInputElement | null>;
	readonly saved: boolean;
	readonly onCommand: (command: BrowserPaneCommand['command'], options?: BrowserPaneOptions) => void;
	readonly onBookmark: () => void;
	readonly onDownload: (id: string, answer: 'save' | 'cancel' | 'show') => void;
	readonly onMenu: () => void;
	readonly onStopAgent?: () => void;
	readonly detached?: boolean;
	readonly onDetach: () => void;
	readonly onClose: () => void;
	readonly onSuggestionsOpen: (open: boolean) => void;
	readonly onError: (message: string) => void;
}): ReactElement {
	const url = blank(tab) ? '' : tab.url;
	const { t } = useTranslation();
	const [address, setAddress] = useState(url);
	const edited = useRef(false);
	useEffect(() => {
		if (!tab.error && !edited.current) setAddress(url);
	}, [url, tab.error]);
	const held = document.activeElement;
	const asked = !url && !tab.agent && (held === document.body || held?.closest('[data-browser-pane]') != null);
	const [suggestions, setSuggestions] = useState<BrowserPlace[]>([]);
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(-1);
	const [hasLogins, setHasLogins] = useState(false);
	const web = isRemoteUrl(url);
	const reached = web && !tab.error;
	const secure = reached && (url.startsWith('https:') || new URL(url).hostname.endsWith('.onion'));
	const Site = !reached ? Search : secure ? Lock : LockOpen;
	const list = suggestions.slice(0, 8);
	const chosen = list[active]?.url ?? address;
	const showing = open && list.length > 0;
	useEffect(() => onSuggestionsOpen(showing), [showing, onSuggestionsOpen]);
	useEffect(() => {
		void window.browserPane.passwordsMatch(tab.targetId).then((logins) => setHasLogins(logins.length > 0));
	}, [tab.targetId, tab.url]);
	const close = (): void => {
		edited.current = false;
		setOpen(false);
		setActive(-1);
	};
	const go = (value: string): void => {
		close();
		onCommand('navigate', { url: value, focus: true });
	};
	const actions = [
		{
			label: t('start.back', 'Back'),
			icon: ArrowLeft,
			disabled: !tab.back,
			run: (focus: boolean) => onCommand('back', { focus }),
			list: () => onCommand('entries', { back: true }),
		},
		{
			label: t('browserPane.forward', 'Forward'),
			icon: ArrowRight,
			disabled: !tab.forward,
			run: (focus: boolean) => onCommand('forward', { focus }),
			list: () => onCommand('entries'),
		},
		tab.loading
			? { label: t('browserPane.stopLoading', 'Stop loading'), icon: X, disabled: false, run: (focus: boolean) => onCommand('stop', { focus }) }
			: { label: t('settings.shortcuts.keys.browserReload', 'Reload'), icon: RotateCw, disabled: false, run: (focus: boolean) => onCommand('reload', { focus }) },
	];
	const vpn = useVpn();
	const look = tab.route === 'direct' ? undefined : ROUTE_LOOKS[tab.route];
	const vpnLabel =
		vpn?.state.status === 'connected'
			? t('browserPane.vpn.connected', { location: vpn.state.location.name })
			: vpn?.state.status === 'connecting'
				? t('browserPane.vpn.connecting')
				: t('browserPane.vpn.blocked');
	const blocked = tab.blocked ?? [];
	const count = blocked.filter((item) => item.reason !== 'tracker').length + (tab.trackers ?? 0);
	const trailing = [
		{ label: t('browserPane.stopAssistant', 'Stop the assistant'), icon: Square, show: Boolean(onStopAgent), run: () => onStopAgent?.() },
		{
			label: t('browserPane.blockedRequests', { count, defaultValue: '{{count}} blocked requests on this page' }),
			icon: ShieldAlert,
			show: blocked.length > 0,
			run: () =>
				void window.win.showContextMenu([
					...(tab.trackers
						? [{ id: 'trackers', label: t('browserPane.trackers', { count: tab.trackers }), enabled: false }]
						: []),
					...blocked
						.slice(-MENU_BLOCKED)
						.reverse()
						.map((item, index) => ({
							id: String(index),
							label: `${t(BLOCKED_REASONS[item.reason])}: ${item.url}`.slice(0, 90),
							enabled: false,
						})),
				]),
		},
		{
			label: t('browserPane.fillPassword', 'Fill a saved password'),
			icon: KeyRound,
			show: hasLogins,
			run: () =>
				void window.browserPane.passwordsMatch(tab.targetId).then(async (logins) => {
					const choice =
						logins.length === 1
							? logins[0].id
							: await window.win.showContextMenu(
									logins.map(({ id, username, url, savedFor }) => ({
										id,
										label: `${(username.trim() || url).slice(0, 60)}${savedFor ? ` · ${t('mainProcess.loginSavedFor', { savedFor })}` : ''}`.slice(0, 120),
									}))
								);
					if (choice)
						void window.browserPane
							.passwordsFill(tab.targetId, choice)
							.catch((cause: unknown) => onError(cause instanceof Error ? cause.message : String(cause)));
				}),
		},
		{
			label: t('browserPane.downloads.title'),
			icon: Download,
			show: downloads.length > 0,
			run: () => void choose(downloadChoices(downloads, t, onDownload)),
		},
		{ label: t('browserPane.menu.title'), icon: EllipsisVertical, show: true, run: onMenu },
		{ label: t('browserPane.detach', 'Open in a new window'), icon: AppWindow, show: !detached, run: onDetach },
		detached
			? { label: t('browserPane.attach', 'Move back beside the chat'), icon: PanelRight, show: true, run: onClose }
			: { label: t('browserPane.hide', 'Hide browser'), icon: PanelRightClose, show: true, run: onClose },
	];

	return (
		<>
			<div className="@container flex h-10 shrink-0 items-center gap-1 px-2" style={DRAG}>
				{actions.map(({ label, icon: Icon, disabled, run, list: entries }) => (
					<Button
						key={label}
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label={label}
						title={label}
						style={NO_DRAG}
						className={cn(disabled && 'hidden @[20rem]:inline-flex')}
						disabled={disabled}
						onClick={(event) => run(event.detail > 0)}
						onContextMenu={(event) => {
							event.preventDefault();
							entries?.();
						}}
					>
						<Icon />
					</Button>
				))}
				{look ? (
					<Badge variant="secondary" title={t(look.hint)} className="h-7 shrink-0 gap-1 px-2.5" style={NO_DRAG}>
						<look.icon aria-hidden="true" />
						<span className="sr-only @[30rem]:not-sr-only">{tab.route === 'vpn' ? vpnLabel : t(look.label)}</span>
						<span className="sr-only">. {t(look.hint)}</span>
					</Badge>
				) : null}
				<div className="@container relative min-w-0 flex-1" style={NO_DRAG}>
					<form
						onSubmit={(event) => {
							event.preventDefault();
							go(chosen);
						}}
					>
						<Site
							role="img"
							aria-hidden={!reached}
							aria-label={t(secure ? 'browserPane.secure' : 'browserPane.insecure')}
							className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground"
						/>
						<Input
							ref={field}
							aria-label={t('settings.browser.bookmarksPage.address', 'Address')}
							placeholder={t('browserPane.addressPlaceholder', 'Search or enter an address')}
							autoComplete="off"
							autoFocus={asked}
							value={address}
							spellCheck={false}
							className={cn('h-7 rounded-full bg-muted pr-3 pl-8 text-xs md:text-xs', web && '@[6rem]:pr-8', web && tab.zoom && '@[14rem]:pr-20')}
							onChange={(event) => {
								edited.current = true;
								setAddress(event.target.value);
								setActive(-1);
								void window.browserPane
									.suggest(event.target.value)
									.then((places) => {
										setSuggestions(places);
										setOpen(true);
									})
									.catch(() => undefined);
							}}
							onFocus={(event) => event.target.select()}
							onBlur={close}
							onKeyDown={(event) => {
								if (event.key === 'Enter' && event.altKey) {
									event.preventDefault();
									onCommand('new', { url: chosen, route: tab.route, focus: true });
									setAddress(url);
									close();
								} else if (event.key === 'Escape') {
									setAddress(url);
									close();
								} else if (!showing) {
									return;
								} else if (event.key === 'ArrowDown') {
									event.preventDefault();
									setActive((current) => Math.min(current + 1, list.length - 1));
								} else if (event.key === 'ArrowUp') {
									event.preventDefault();
									setActive((current) => Math.max(current - 1, -1));
								}
							}}
						/>
					</form>
					{web ? (
						<div className="absolute inset-y-0 right-1 hidden items-center @[6rem]:flex">
							{tab.zoom ? (
								<Button
									type="button"
									variant="ghost"
									size="xs"
									aria-label={`${t('settings.shortcuts.keys.browserZoomReset')} (${Math.round(tab.zoom * 100)}%)`}
									title={t('settings.shortcuts.keys.browserZoomReset')}
									className="hidden rounded-full px-1.5 tabular-nums text-muted-foreground @[14rem]:inline-flex"
									onClick={() => onCommand('zoomReset')}
								>
									{Math.round(tab.zoom * 100)}%
								</Button>
							) : null}
							<Button
								type="button"
								variant="ghost"
								size="icon-xs"
								aria-label={saved ? t('settings.browser.bookmarksPage.edit', 'Edit bookmark') : t('settings.shortcuts.keys.browserBookmark', 'Bookmark this page')}
								aria-pressed={saved}
								title={saved ? t('settings.browser.bookmarksPage.edit', 'Edit bookmark') : t('settings.shortcuts.keys.browserBookmark', 'Bookmark this page')}
								className="rounded-full"
								onClick={onBookmark}
							>
								<Star className={cn(saved && 'fill-current')} />
							</Button>
						</div>
					) : null}
					{showing ? (
						<ul
							role="listbox"
							aria-label={t('browserPane.suggestions', 'Address suggestions')}
							className="absolute inset-x-0 top-[calc(100%+6px)] z-50 max-h-80 overflow-y-auto rounded-xl border border-border/70 bg-popover p-1 text-xs shadow-lg"
						>
							{list.map((place, index) => (
								<li key={place.url}>
									<button
										type="button"
										role="option"
										aria-selected={index === active}
										className={cn(
											'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left',
											index === active ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'
										)}
										onMouseDown={(event) => event.preventDefault()}
										onMouseEnter={() => setActive(index)}
										onClick={() => go(place.url)}
									>
										<Globe className="size-3.5 shrink-0 text-muted-foreground" />
										<span className="flex min-w-0 flex-col">
											{place.title ? <span className="truncate font-medium">{place.title}</span> : null}
											<span className="truncate text-muted-foreground">{place.url}</span>
										</span>
									</button>
								</li>
							))}
						</ul>
					) : null}
				</div>
				{trailing
					.filter((item) => item.show)
					.map(({ label, icon: Icon, run }) => (
						<Button
							key={label}
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={label}
							title={label}
							style={NO_DRAG}
							onClick={run}
						>
							<Icon />
						</Button>
					))}
			</div>
			<div className={cn('h-0.5 shrink-0 bg-border', tab.loading && 'animate-pulse bg-primary')} />
		</>
	);
}
