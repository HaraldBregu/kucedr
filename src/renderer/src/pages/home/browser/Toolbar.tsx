import { useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
	ArrowLeft,
	ArrowRight,
	BookMarked,
	ExternalLink,
	Globe,
	Info,
	KeyRound,
	PanelRightClose,
	RotateCw,
	ShieldAlert,
	Square,
	Star,
	X,
} from 'lucide-react';
import type { BrowserBlocked, BrowserPaneCommand, BrowserPaneTab } from '../../../../../shared/browser';
import type { BrowserPlace } from '../../../../../shared/browser_import';
import { loginLabel } from '../../../../../shared/login_label';
import type { ContextMenuDescriptor } from '../../../../../shared/window_types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { ROUTE_LOOKS } from './routes';
import { useVpn } from './vpn';

const DRAG = { WebkitAppRegion: 'drag' } as CSSProperties;
const NO_DRAG = { WebkitAppRegion: 'no-drag' } as CSSProperties;
// Native menus hold up to 1000 items across submenus; the full list is in Settings.
const MENU_BOOKMARKS = 900;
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
	onCommand,
	onStopAgent,
	onClose,
	onSuggestionsOpen,
	onError,
}: {
	readonly tab: BrowserPaneTab;
	readonly onCommand: (command: BrowserPaneCommand['command'], url?: string) => void;
	readonly onStopAgent?: () => void;
	readonly onClose: () => void;
	readonly onSuggestionsOpen: (open: boolean) => void;
	readonly onError: (message: string) => void;
}): ReactElement {
	const blank = tab.url === 'about:blank' || tab.url === '';
	const { t } = useTranslation();
	const [address, setAddress] = useState(blank ? '' : tab.url);
	useEffect(() => {
		if (!tab.error) setAddress(blank ? '' : tab.url);
	}, [tab.url, tab.error, blank]);
	const [suggestions, setSuggestions] = useState<BrowserPlace[]>([]);
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(-1);
	const [hasLogins, setHasLogins] = useState(false);
	const [saved, setSaved] = useState(false);
	const [info, setInfo] = useState(false);
	const web = /^https?:/i.test(tab.url);
	const refreshSaved = (): void =>
		void window.browserPane.bookmarks().then((bookmarks) => setSaved(bookmarks.some((place) => place.url === tab.url)));
	useEffect(refreshSaved, [tab.url]);
	const toggleBookmark = async (): Promise<void> => {
		if (!saved) await window.browserPane.bookmarksAdd({ url: tab.url, title: tab.title });
		else {
			const folders = await window.browserPane.bookmarkFolders();
			const choice = await window.win.showContextMenu([
				{
					type: 'submenu',
					label: 'Move to folder',
					items: [
						{ id: 'folder:', label: 'Top level' },
						...folders.slice(0, 200).map((folder) => ({ id: `folder:${folder}`, label: folder.replace(/\//g, ' › ').slice(0, 100) })),
					],
				},
				{ id: 'remove', label: 'Remove bookmark' },
				{ id: 'edit', label: 'Edit bookmarks…' },
			]);
			if (choice === 'edit') window.location.hash = '#/settings/browser/bookmarks';
			if (choice === 'remove') await window.browserPane.bookmarksDelete([tab.url]);
			if (choice?.startsWith('folder:')) await window.browserPane.bookmarksMove([tab.url], choice.slice('folder:'.length));
		}
		refreshSaved();
	};
	const list = suggestions.slice(0, 8);
	const showing = open && list.length > 0;
	useEffect(() => onSuggestionsOpen(showing || info), [showing, info, onSuggestionsOpen]);
	useEffect(() => {
		void window.browserPane.passwordsMatch(tab.targetId).then((logins) => setHasLogins(logins.length > 0));
	}, [tab.targetId, tab.url]);
	const close = (): void => {
		setOpen(false);
		setActive(-1);
	};
	const go = (value: string): void => {
		close();
		onCommand('navigate', value);
	};
	const actions = [
		{ label: 'Back', icon: ArrowLeft, disabled: !tab.back, run: () => onCommand('back') },
		{ label: 'Forward', icon: ArrowRight, disabled: !tab.forward, run: () => onCommand('forward') },
		tab.loading
			? { label: 'Stop loading', icon: X, disabled: false, run: () => onCommand('stop') }
			: { label: 'Reload', icon: RotateCw, disabled: false, run: () => onCommand('reload') },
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
		{ label: 'Stop the assistant', icon: Square, show: Boolean(onStopAgent), run: () => onStopAgent?.() },
		{
			label: `${count} blocked ${count === 1 ? 'request' : 'requests'} on this page`,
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
			label: 'Bookmarks',
			icon: BookMarked,
			show: true,
			run: () =>
				void window.browserPane.bookmarks().then(async (bookmarks) => {
					const shown = bookmarks.slice(0, MENU_BOOKMARKS);
					// Each folder is a submenu above the bookmarks it holds directly.
					const level = (path: string): ContextMenuDescriptor[] => {
						const prefix = path ? `${path}/` : '';
						const children = [
							...new Set(
								shown.flatMap((place) =>
									place.folder?.startsWith(prefix) && place.folder !== path
										? [place.folder.slice(prefix.length).split('/')[0]]
										: []
								)
							),
						];
						return [
							...children.map((name) => ({
								type: 'submenu' as const,
								label: name.slice(0, 70),
								items: level(prefix + name),
							})),
							...shown.flatMap((place, index) =>
								(place.folder ?? '') === path
									? [{ id: String(index), label: (place.title.trim() || place.url).slice(0, 70) }]
									: []
							),
						];
					};
					const choice = await window.win.showContextMenu(
						bookmarks.length
							? [
									...level(''),
									{ type: 'separator' as const },
									{ id: 'all', label: `All bookmarks (${bookmarks.length})…` },
								]
							: [{ id: 'import', label: 'Import bookmarks from another browser…' }]
					);
					if (choice === 'import') window.location.hash = '#/settings/browser';
					else if (choice === 'all') window.location.hash = '#/settings/browser/bookmarks';
					else if (choice !== null) onCommand('navigate', shown[Number(choice)].url);
				}),
		},
		{
			label: 'Fill a saved password',
			icon: KeyRound,
			show: hasLogins,
			run: () =>
				void window.browserPane.passwordsMatch(tab.targetId).then(async (logins) => {
					const choice =
						logins.length === 1
							? logins[0].id
							: await window.win.showContextMenu(
									logins.map((login) => ({ id: login.id, label: loginLabel(login) }))
								);
					if (choice)
						void window.browserPane
							.passwordsFill(tab.targetId, choice)
							.catch((cause: unknown) => onError(cause instanceof Error ? cause.message : String(cause)));
				}),
		},
		{
			label: t('browserPane.handoff.open'),
			icon: ExternalLink,
			show: web && tab.route === 'direct',
			run: () => onCommand('handoff'),
		},
		{ label: 'Hide browser', icon: PanelRightClose, show: true, run: onClose },
	];

	return (
		<>
			<div className="flex h-10 shrink-0 items-center gap-1 px-2" style={DRAG}>
				{actions.map(({ label, icon: Icon, disabled, run }) => (
					<Button
						key={label}
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label={label}
						title={label}
						style={NO_DRAG}
						disabled={disabled}
						onClick={run}
					>
						<Icon />
					</Button>
				))}
				{look ? (
					<Badge variant="secondary" title={t(look.hint)} className="h-7 shrink-0 gap-1 px-2.5" style={NO_DRAG}>
						<look.icon aria-hidden="true" />
						{tab.route === 'vpn' ? vpnLabel : t(look.label)}
						<span className="sr-only">. {t(look.hint)}</span>
					</Badge>
				) : null}
				<div className="relative min-w-0 flex-1" style={NO_DRAG}>
					<form
						onSubmit={(event) => {
							event.preventDefault();
							go(active >= 0 ? list[active].url : address);
						}}
					>
						<Input
							aria-label="Address"
							placeholder="Search or enter an address"
							autoComplete="off"
							autoFocus={blank}
							value={address}
							spellCheck={false}
							className={cn('h-7 rounded-full bg-muted px-3 text-xs md:text-xs', web && 'pr-8')}
							onChange={(event) => {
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
								if (!showing) return;
								if (event.key === 'ArrowDown') {
									event.preventDefault();
									setActive((current) => Math.min(current + 1, list.length - 1));
								} else if (event.key === 'ArrowUp') {
									event.preventDefault();
									setActive((current) => Math.max(current - 1, -1));
								} else if (event.key === 'Escape') {
									close();
								}
							}}
						/>
					</form>
					{web ? (
						<Button
							type="button"
							variant="ghost"
							size="icon-xs"
							aria-label={saved ? 'Edit bookmark' : 'Bookmark this page'}
							aria-pressed={saved}
							title={saved ? 'Edit bookmark' : 'Bookmark this page'}
							className="absolute top-1/2 right-1 -translate-y-1/2 rounded-full"
							onClick={() => void toggleBookmark().catch(() => undefined)}
						>
							<Star className={cn(saved && 'fill-current')} />
						</Button>
					) : null}
					{showing ? (
						<ul
							role="listbox"
							aria-label="Address suggestions"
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
				<Popover open={info} onOpenChange={setInfo}>
					<PopoverTrigger asChild>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={t('browserPane.about.title')}
							title={t('browserPane.about.title')}
							style={NO_DRAG}
						>
							<Info />
						</Button>
					</PopoverTrigger>
					<PopoverContent align="end" className="flex flex-col gap-2 text-xs">
						<p className="font-medium">{t('browserPane.about.title')}</p>
						<p>{t('browserPane.about.supports')}</p>
						<p>{t('browserPane.about.limits')}</p>
						{web && tab.route === 'direct' ? (
							<Button
								type="button"
								size="sm"
								onClick={() => {
									setInfo(false);
									onCommand('handoff');
								}}
							>
								{t('browserPane.handoff.open')}
							</Button>
						) : null}
					</PopoverContent>
				</Popover>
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
