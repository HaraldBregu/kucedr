import { useEffect, useEffectEvent, useRef, useState, type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { SHORTCUTS, type ShortcutId } from '@shared/app_types';
import type {
	BrowserPaneCommand,
	BrowserPaneOptions,
	BrowserPaneState,
	BrowserPaneTab,
	BrowserShortcut,
} from '../../../../../shared/browser';
import type { BrowserSource } from '../../../../../shared/browser_import';
import { pressed } from '../../../../../shared/pressed';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { blank } from './blank';
import { useBookmark } from './bookmark';
import { BrowserImportOffer } from './ImportOffer';
import { BrowserDanger } from './Danger';
import { BrowserDownloadBar } from './Download';
import { BrowserFailed } from './Failed';
import { BrowserFind } from './Find';
import { BrowserPermissionBar } from './Permission';
import { BrowserHandoffBar } from './Handoff';
import { BrowserOffer } from './Offer';
import { BrowserScreen } from './Screen';
import { BrowserStart } from './Start';
import { BrowserTabs } from './Tabs';
import { BrowserToolbar } from './Toolbar';
import { showMenu } from './menu';
import { showTabMenu } from './tab';
import { EditDialog } from '../../settings/pages/browser/EditDialog';
import { IS_MAC } from '@/lib/platform';

const IMPORT_OFFER_KEY = 'kucedr-browser-import-offer-shown';
const NO_VALUES = {};

export function BrowserPane({
	tabs,
	acting,
	downloads,
	reopen,
	chat,
	detached,
	onStop,
	onClose,
}: BrowserPaneState & {
	readonly chat?: string;
	readonly onStop?: () => void;
	readonly onClose: () => void;
}): ReactElement {
	const active = tabs.reduce((latest, tab) => (tab.order > latest.order ? tab : latest));
	const busy = acting.includes(active.chat);
	const root = useRef<HTMLElement>(null);
	const address = useRef<HTMLInputElement>(null);
	const finder = useRef<HTMLInputElement>(null);
	const held = useRef(Boolean(detached));
	const signed = useRef(false);
	const request = active.login?.id;
	const [finding, setFinding] = useState<string>();
	const [query, setQuery] = useState('');
	const [about, setAbout] = useState(false);
	const bookmark = useBookmark(active);
	const [error, setError] = useState<string | null>(null);
	const { t } = useTranslation();
	// The saved passwords are locked behind the primary password and a login was just picked.
	const [unlocking, setUnlocking] = useState<string>();
	useEffect(
		() =>
			window.browserPane.onPasswordsLocked((targetId) => {
				void window.browserPane.passwordsStatus().then((status) => {
					if (status.primary.touch && status.touchIdAvailable)
						void window.browserPane.passwordsUnlock(null, targetId).catch(() => setUnlocking(targetId));
					else setUnlocking(targetId);
				});
			}),
		[]
	);
	const [suggesting, setSuggesting] = useState(false);
	const [importSources, setImportSources] = useState<BrowserSource[] | null>(null);
	useEffect(() => {
		if (window.localStorage.getItem(IMPORT_OFFER_KEY)) return;
		let active = true;
		void window.browserPane.sources(false).then((sources) => {
			if (!active || sources.length === 0) return;
			window.localStorage.setItem(IMPORT_OFFER_KEY, 'shown');
			setImportSources(sources);
		}).catch(() => undefined);
		return () => {
			active = false;
		};
	}, []);
	useEffect(() => setError(null), [active.targetId, active.url]);
	useEffect(() => {
		if (held.current && document.activeElement === document.body) root.current?.focus();
	});
	useEffect(() => window.browserPane.onHeld(() => root.current?.focus()), []);
	useEffect(
		() =>
			window.browserPane.onManagePasswords(() => {
				window.location.hash = '#/settings/browser/passwords';
			}),
		[]
	);
	const fail = (cause: unknown): void => setError(cause instanceof Error ? cause.message : String(cause));
	const run = (
		targetId: string,
		command: BrowserPaneCommand['command'],
		options?: BrowserPaneOptions
	): void => {
		setError(null);
		void window.browserPane.command({ targetId, command, ...options }).catch(fail);
	};
	const find = (text: string, back?: boolean): void =>
		void window.browserPane
			.command({ targetId: active.targetId, command: 'find', text, back })
			.catch(() => undefined);
	const answer = (id: string, choice: 'save' | 'cancel' | 'dismiss' | 'show'): void =>
		void window.browserPane.downloadAnswer(id, choice).catch(fail);
	const at = tabs.indexOf(active);
	const select = (tab: BrowserPaneTab | undefined): void => {
		if (tab) run(tab.targetId, 'focus', { focus: true });
	};
	const openFind = (): void => {
		flushSync(() => setFinding(active.targetId));
		finder.current?.focus();
		finder.current?.select();
	};
	const step = (back: boolean): void => {
		if (!query) return;
		setFinding(active.targetId);
		find(query, back);
	};
	const send = (command: BrowserPaneCommand['command']) => (): void => run(active.targetId, command);
	const actions: Partial<Record<ShortcutId, (digit: number) => void>> = {
		browserNewTab: () => {
			root.current?.focus();
			run(active.targetId, 'new');
		},
		browserCloseTab: () => {
			root.current?.focus();
			run(active.targetId, 'close', { focus: true });
		},
		browserReopenTab: () => run(active.targetId, 'reopen', { focus: true }),
		browserNextTab: () => select(tabs[(at + 1) % tabs.length]),
		browserPreviousTab: () => select(tabs.at(at - 1)),
		browserSelectTab: (digit) => select(digit === 9 ? tabs.at(-1) : tabs[digit - 1]),
		browserAddress: () => {
			address.current?.focus();
			address.current?.select();
		},
		browserReload: send('reload'),
		browserHardReload: send('hardReload'),
		browserInspect: send('inspect'),
		browserFind: openFind,
		browserFindNext: () => step(false),
		browserFindPrevious: () => step(true),
		browserBookmark: () => void bookmark.toggle().catch(fail),
		browserSave: send('save'),
		browserPrint: send('print'),
		browserZoomIn: send('zoomIn'),
		browserZoomOut: send('zoomOut'),
		browserZoomReset: send('zoomReset'),
	};
	const perform = ({ id, digit = 0 }: BrowserShortcut): void => {
		const shortcut = SHORTCUTS.find((item) => item.id === id);
		if (blank(active) && shortcut && 'target' in shortcut && shortcut.target === 'page') return;
		actions[id]?.(digit);
	};
	const relay = useEffectEvent(perform);
	const relayApp = useEffectEvent((id: ShortcutId) => {
		if (id.startsWith('browser')) perform({ id });
		else if (!root.current?.contains(document.activeElement)) return;
		else if (id === 'commandMenu') perform({ id: 'browserFind' });
		else if (id === 'chatHistory') perform({ id: 'browserBookmark' });
	});
	useEffect(() => {
		const offs = [
			window.browserPane.onShortcut((shortcut) => relay(shortcut)),
			window.app.onShortcut((id) => relayApp(id)),
		];
		return () => offs.forEach((off) => off());
	}, []);

	return (
		<section
			ref={root}
			tabIndex={-1}
			aria-label={t('settings.browser.title', 'Browser')}
			data-browser-pane={blank(active) ? 'start' : 'page'}
			className="flex h-full min-w-0 flex-col bg-background outline-none"
			onFocus={() => {
				held.current = true;
			}}
			onBlur={(event) => {
				held.current = event.currentTarget.contains(event.relatedTarget);
			}}
			onKeyDown={(event) => {
				const shortcut = pressed(
					{
						key: event.key,
						code: event.code,
						control: event.ctrlKey,
						meta: event.metaKey,
						shift: event.shiftKey,
						alt: event.altKey,
					},
					IS_MAC
				);
				if (!shortcut || (shortcut.target === 'page' && blank(active))) return;
				event.preventDefault();
				if (!event.currentTarget.contains(event.target as Node)) return;
				if (!event.repeat || shortcut.target === 'page') perform(shortcut);
			}}
			// On macOS the mouse's back and forward buttons over the tab strip and toolbar move the tab;
			// Windows and Linux route them in the main process.
			onMouseUp={(event) => {
				if (!IS_MAC || (event.button !== 3 && event.button !== 4)) return;
				run(active.targetId, event.button === 3 ? 'back' : 'forward');
			}}
		>
			{importSources && (
				<BrowserImportOffer sources={importSources} onDismiss={() => setImportSources(null)} />
			)}
			<BrowserTabs
				tabs={tabs}
				active={active.targetId}
				detached={detached}
				onSelect={(targetId, focus) => run(targetId, 'focus', { focus })}
				onClose={(targetId) => run(targetId, 'close', { focus: targetId === active.targetId })}
				onNew={(route) => run(active.targetId, 'new', { route })}
				onMove={(targetId, index) => run(targetId, 'move', { index })}
				onMute={(targetId) => run(targetId, 'mute')}
				onMenu={(tab) => void showTabMenu({ tab, tabs, reopen, t, run }).catch(fail)}
			/>
			<BrowserToolbar
				key={active.targetId}
				tab={active}
				downloads={downloads}
				field={address}
				saved={bookmark.saved}
				onCommand={(command, options) => run(active.targetId, command, options)}
				onBookmark={() => void bookmark.toggle().catch(fail)}
				onDownload={answer}
				onMenu={() =>
					void showMenu({
						tab: active,
						reopen,
						t,
						run: (command, options) => run(active.targetId, command, options),
						perform,
						onAbout: () => setAbout(true),
					}).catch(fail)
				}
				onStopAgent={busy && active.chat === chat ? onStop : undefined}
				detached={detached}
				onDetach={() => void window.browserPane.detach().catch(fail)}
				onClose={onClose}
				onSuggestionsOpen={setSuggesting}
				onError={setError}
			/>
			{finding === active.targetId ? (
				<BrowserFind
					field={finder}
					text={query}
					found={active.found}
					onText={(text) => {
						setQuery(text);
						find(text);
					}}
					onFind={find}
					onClose={() => {
						setFinding(undefined);
						run(active.targetId, 'find', { focus: true });
					}}
				/>
			) : null}
			{active.offer ? (
				<BrowserOffer
					offer={active.offer}
					onAnswer={(answer) =>
						void window.browserPane
							.passwordsOffer(active.targetId, answer)
							.catch(fail)
					}
				/>
			) : null}
			{downloads
				.filter((download) => download.targetId === active.targetId && !download.dismissed)
				.map((download) => (
					<BrowserDownloadBar
						key={download.id}
						download={download}
						onAnswer={(choice) => answer(download.id, choice)}
					/>
				))}
			{active.permission ? (
				<BrowserPermissionBar
					permission={active.permission}
					onAnswer={(answer) =>
						void window.browserPane
							.permissionAnswer(active.targetId, answer)
							.catch(fail)
					}
				/>
			) : null}
			{active.handoff ? (
				<BrowserHandoffBar
					reason={active.handoff}
					onOpen={() => run(active.targetId, 'handoff')}
					onDismiss={() => run(active.targetId, 'dismiss')}
				/>
			) : null}
			{error ? (
				<p role="alert" className="shrink-0 truncate px-3 py-1 text-xs text-destructive">
					{error}
				</p>
			) : null}
			<div
				className={cn(
					'flex min-h-0 flex-1 flex-col border-2 border-transparent transition-colors',
					busy && 'border-primary'
				)}
			>
				{busy ? (
					<span role="status" className="sr-only">
						{t('browserPane.assistantBusy', 'The assistant is using this page')}
					</span>
				) : null}
				<BrowserScreen
					targetId={active.targetId}
					suppressed={suggesting}
					cover={
						active.danger ? (
							<BrowserDanger
								url={active.danger}
								busy={busy}
								onContinue={() =>
									void window.browserPane
										.dangerContinue(active.targetId)
										.catch(fail)
								}
							/>
						) : active.error ? (
							<BrowserFailed
								error={active.error}
								onRetry={blank(active) ? undefined : () => run(active.targetId, 'reload')}
							/>
						) : blank(active) && !active.loading ? (
							<BrowserStart
								key={active.targetId}
								route={active.route}
								onOpen={(url) => run(active.targetId, 'navigate', { url, focus: true })}
							/>
						) : undefined
					}
				/>
			</div>
			<EditDialog
				title={t('settings.browser.passwordsPage.unlockTitle')}
				description={t('settings.browser.passwordsPage.unlockDescription')}
				fields={[{ name: 'password', label: t('settings.browser.passwordsPage.primary'), type: 'password' }]}
				values={unlocking ? NO_VALUES : null}
				onClose={() => {
					setUnlocking(undefined);
					run(active.targetId, 'focus', { focus: true });
				}}
				onSave={async (values) => {
					await window.browserPane.passwordsUnlock(values.password ?? '', unlocking);
				}}
			/>
			<EditDialog
				key={request}
				title={t('common.signIn')}
				description={t('browserPane.login.description', { site: active.login?.site })}
				fields={[
					{ name: 'username', label: t('browserPane.login.username') },
					{ name: 'password', label: t('browserPane.login.password'), type: 'password' },
				]}
				values={active.login ? NO_VALUES : null}
				action={t('common.signIn')}
				onClose={() => {
					if (!signed.current && request !== undefined)
						void window.browserPane.loginAnswer(active.targetId, request, null).catch(fail);
					signed.current = false;
					run(active.targetId, 'focus', { focus: true });
				}}
				onSave={async ({ username = '', password = '' }) => {
					if (request !== undefined)
						await window.browserPane.loginAnswer(active.targetId, request, { username, password });
					signed.current = true;
				}}
			/>
			<Dialog open={about} onOpenChange={setAbout}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{t('browserPane.about.title')}</DialogTitle>
						<DialogDescription className="space-y-2">
							<span className="block">{t('browserPane.about.supports')}</span>
							<span className="block">{t('browserPane.about.limits')}</span>
						</DialogDescription>
					</DialogHeader>
				</DialogContent>
			</Dialog>
		</section>
	);
}
