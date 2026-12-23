import { BrowserWindow, clipboard, dialog, session, shell, systemPreferences, type WebContents } from 'electron';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { BROWSER_COMMANDS, BROWSER_ROUTES, type BrowserConnections } from '../../shared/browser';
import { SEARCH_ENGINES } from '../../shared/engines';
import { BrowserChannels } from '../../shared/ipc_channels_definitions';
import { pollAutofill } from '../agent/tools/web/browser/autofill';
import { command } from '../agent/tools/web/browser/command';
import { findTab } from '../agent/tools/web/browser/find';
import { forget } from '../agent/tools/web/browser/forget';
import { leaveFullScreen } from '../agent/tools/web/browser/leave';
import { answerLogin } from '../agent/tools/web/browser/login';
import { acting, pane, paneDownloads, paneEvents, paneShown, paneTabs } from '../agent/tools/web/browser/pane';
import { currentWorkspace } from '../workspaces/current';
import { workspaceScope } from '../workspaces/scope';
import { tabs } from '../agent/tools/web/browser/tabs';
import { profileFiles } from '../browser/files';
import { importFiles } from '../browser/import';
import { history } from '../browser/history';
import { library } from '../browser/library';
import { BROWSER_FILES } from '../browser/stores';
import { confirmDeletion } from '../browser/confirm';
import { concealed } from '../browser/concealed';
import { bookmarksHtml } from '../browser/html';
import {
	addFolder,
	bookmarkFolders,
	deleteFolder,
	moveBookmarks,
	removeBookmarks,
	renameFolder,
	restoreBookmarks,
} from '../browser/bookmarks';
import { loadTranslations } from '../i18n';
import { getAgentCursor, getLanguage, getReopenTabs, setAgentCursor, setReopenTabs } from '../settings_store';
import { fillOrUnlock } from '../browser/unlock';
import { fillLogin } from '../browser/fill';
import { userCheck, userVerified, verifyUser } from '../lock/verify';
import { deleteAddress, listAddresses, saveAddress } from '../browser/addresses';
import { ADDRESS_FIELDS } from '../../shared/browser_import';
import {
	addLogin,
	clearLogins,
	countLogins,
	deleteLogin,
	exportLogins,
	keystoreName,
	lockPasswords,
	primaryState,
	restoreLogin,
	setPrimary,
	unlockPrimary,
	unlockWithTouch,
	secretFor,
	importLogins,
	listLogins,
	matchLogins,
	neverSites,
	passwordsAvailable,
	setNever,
	updateLogin,
} from '../browser/passwords';
import { answerOffer } from '../agent/tools/web/browser/capture';
import { answerPermission } from '../agent/tools/web/browser/answer';
import { pass } from '../agent/tools/web/browser/pass';
import { answerDownload } from '../agent/tools/web/browser/release';
import { requireUnrestrictedNetwork } from '../privacy/state';
import { whenQuitting } from '../quit/when';
import { vpnProvider } from '../vpn/registry';
import { vpnChanged, vpnStatus } from '../vpn/state';
import { connections } from '../browser/connections';
import { acceptedProxy, HOST_PORT } from '../browser/proxy';
import { findTor } from '../browser/tor';
import { pickFiles } from '../browser/pick';
import { browserSources, foundApps, foundProfiles } from '../browser/sources';
import { importSignIns } from '../browser/signins';
import { carryOver, oldAgentProfile } from '../browser/carry';
import { suggest } from '../browser/suggest';
import { wake } from '../browser/wake';
import type { AppRegistry } from '../apps/app_registry';
import type { EventBus } from '../event_bus';
import type { WindowContextManager } from '../window_context';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';

const WISH_MS = 2_000;
const LAYOUT_MS = 200;
const targetId = z.string().regex(/^t\d+$/);
const edge = z.number().int().min(0).max(16_384);
const commandSchema = z.object({
	targetId: targetId.optional(),
	command: z.enum(BROWSER_COMMANDS),
	url: z.string().max(4096).optional(),
	text: z.string().max(1024).optional(),
	back: z.boolean().optional(),
	focus: z.boolean().optional(),
	chat: z.string().min(1).max(256).optional(),
	index: z.number().int().min(0).max(10_000).optional(),
	route: z.enum(BROWSER_ROUTES).optional(),
});
function checkConnections(value: unknown): BrowserConnections {
	const { tor, proxy } = z.object({ tor: z.string().trim().max(300), proxy: z.string().trim().max(300) }).parse(value);
	if (tor && !HOST_PORT.test(tor)) throw new Error('Enter the Tor address as host:port, for example 127.0.0.1:9150.');
	if (proxy && !acceptedProxy(proxy)) throw new Error('Enter the proxy as socks5://host:port or http://host:port.');
	return { tor, proxy };
}
const viewSchema = z
	.object({ targetId, x: edge, y: edge, width: edge.min(1), height: edge.min(1), covered: z.boolean() })
	.nullable();

const kindsSchema = z.object({
	bookmarks: z.boolean(),
	history: z.boolean(),
	settings: z.boolean(),
	signIns: z.boolean().optional(),
});
const importSchema = kindsSchema.extend({ sources: z.array(z.string().max(64)).max(200) });
const pickSchema = kindsSchema.extend({ folder: z.boolean() });
const urlSchema = z.string().max(4096);
const folderSchema = z.string().trim().max(2048);
const placeSchema = z.object({
	url: z.string().trim().max(4096),
	title: z.string().trim().max(1024),
	folder: folderSchema.optional().transform((folder) => folder || undefined),
});
const urlsSchema = z.array(z.string().max(4096)).max(10_000);
const addressSchema = z.object(
	Object.fromEntries(ADDRESS_FIELDS.map((field) => [field, z.string().max(500).optional()]))
);
const loginChangeSchema = z.object({
	url: z.string().trim().min(1).max(4096),
	username: z.string().max(1024),
	password: z.string().max(4096),
});

export interface BrowserIpcDeps {
	windows: WindowContextManager;
	apps: AppRegistry;
}

export class BrowserIpc implements IpcModule<BrowserIpcDeps> {
	readonly name = 'browser';

	register({ windows, apps }: BrowserIpcDeps, _eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		const text = (): Record<string, string> =>
			(loadTranslations(getLanguage(), 'main') as unknown as { settings: { browser: Record<string, string> } })
				.settings.browser;

		// In-field password suggestions and offer-to-save: poll the visible tab's own focus while
		// the agent is not driving it, so the list follows the user, not the agent. Only the focused
		// window can have a user typing in it.
		setInterval(() => {
			const focused = BrowserWindow.getFocusedWindow();
			for (const tab of new Set(paneShown.values()))
				if (tab.route === 'direct' && tab.host === focused && !tab.view.webContents.isDestroyed() && !(tab.chat && acting.has(tab.chat)))
					void workspaceScope.run(tab.workspace, () => pollAutofill(tab)).catch(() => undefined);
		}, 250).unref();

		let pending: NodeJS.Timeout | undefined;
		const broadcast = (): void => {
			clearTimeout(pending);
			pending = undefined;
			trusted.broadcastScoped(BrowserChannels.changed, tabs);
		};
		paneEvents.on('change', () => {
			pending ??= setTimeout(broadcast, 100);
		});
		trusted.query(BrowserChannels.state, () => tabs());
		const wishes = new WeakMap<WebContents, number>();
		trusted.commandWithEvent(BrowserChannels.command, async ({ sender }, request) => {
			const parsed = commandSchema.parse(request);
			await command(parsed);
			broadcast();
			if (!parsed.focus) return;
			const current = paneShown.get(sender);
			const opens = ['new', 'reopen', 'duplicate'].includes(parsed.command);
			if (!opens && current && current.id === parsed.targetId && paneTabs.has(current.id) && current.view.getVisible())
				current.view.webContents.focus();
			else wishes.set(sender, Date.now());
		});
		trusted.query(BrowserChannels.sources, () => browserSources());
		trusted.command(BrowserChannels.importData, async (request) => {
			const chosen = importSchema.parse(request);
			const files = chosen.sources.flatMap((id) => {
				const directory = foundProfiles.get(id);
				return directory ? profileFiles(directory, chosen) : [];
			});
			const summary = importFiles(files, chosen);
			if (!chosen.signIns) return summary;
			let signIns = 0;
			const keys = new Map<string, Promise<Buffer>>();
			const errors = [...summary.errors];
			for (const id of chosen.sources) {
				const directory = foundProfiles.get(id);
				if (!directory) continue;
				try {
					signIns += await importSignIns(directory, foundApps.get(id) ?? '', keys);
				} catch (error) {
					errors.push(error instanceof Error ? error.message : String(error));
				}
			}
			return { ...summary, signIns, errors };
		});
		trusted.commandWithEvent(BrowserChannels.importPicked, async ({ sender }, request) => {
			const chosen = pickSchema.parse(request);
			const files = await pickFiles(BrowserWindow.fromWebContents(sender), chosen);
			return files && importFiles(files, chosen);
		});
		trusted.query(BrowserChannels.suggest, (text) => suggest(z.string().max(2048).parse(text)));
		trusted.query(BrowserChannels.bookmarks, () => library().bookmarks);
		trusted.command(BrowserChannels.bookmarksAdd, (place) => {
			const next = placeSchema.parse(place);
			if (!/^https?:\/\/[^/\s]+/i.test(next.url)) throw new Error('Only web pages can be bookmarked.');
			const current = library();
			if (current.bookmarks.some((item) => item.url === next.url)) throw new Error('That address is already bookmarked.');
			library({ ...current, bookmarks: [...current.bookmarks, next] });
		});
		trusted.command(BrowserChannels.bookmarksUpdate, (url, place) => {
			const target = urlSchema.parse(url);
			const next = placeSchema.parse(place);
			if (!/^https?:\/\/[^/\s]+/i.test(next.url)) throw new Error('Enter a web address that starts with https://.');
			const current = library();
			if (next.url !== target && current.bookmarks.some((item) => item.url === next.url))
				throw new Error('That address is already bookmarked.');
			library({ ...current, bookmarks: current.bookmarks.map((item) => (item.url === target ? next : item)) });
		});
		trusted.command(BrowserChannels.bookmarksDelete, (urls) => removeBookmarks(urlsSchema.parse(urls)));
		trusted.command(BrowserChannels.bookmarksMove, (urls, folder) =>
			moveBookmarks(urlsSchema.parse(urls), folderSchema.parse(folder))
		);
		trusted.command(BrowserChannels.bookmarksRestore, () => restoreBookmarks());
		trusted.query(BrowserChannels.bookmarkFolders, () => bookmarkFolders());
		trusted.command(BrowserChannels.folderAdd, (parent, name) =>
			addFolder(folderSchema.parse(parent), z.string().max(200).parse(name))
		);
		trusted.command(BrowserChannels.folderRename, (path, name) =>
			renameFolder(folderSchema.parse(path), z.string().max(200).parse(name))
		);
		trusted.command(BrowserChannels.folderDelete, (path) => deleteFolder(folderSchema.parse(path)));
		trusted.query(BrowserChannels.library, () => {
			const { bookmarks, search } = library();
			return { bookmarks: bookmarks.length, history: history().length, search };
		});
		trusted.query(BrowserChannels.history, () => history());
		trusted.command(BrowserChannels.historyDelete, (url) => {
			const target = urlSchema.parse(url);
			history(
				history().filter((item) => item.url !== target),
				true
			);
			forget(target);
		});
		trusted.commandWithEvent(BrowserChannels.historyClear, async ({ sender }) => {
			const count = history().length;
			const confirmed = await confirmDeletion(
				sender,
				text()[count === 1 ? 'clearHistoryConfirm_one' : 'clearHistoryConfirm_other'].replace('{{count}}', String(count)),
				text().clearHistoryDetail
			);
			if (confirmed) {
				history([], true);
				forget();
			}
			return confirmed;
		});
		trusted.commandWithEvent(BrowserChannels.siteDataClear, async ({ sender }) => {
			const confirmed = await confirmDeletion(sender, text().clearSiteDataConfirm, text().clearSiteDataDetail);
			if (confirmed) {
				const browsing = session.fromPartition(currentWorkspace().partition);
				await Promise.all([browsing.clearStorageData(), browsing.clearCache(), browsing.clearAuthCache()]);
			}
			return confirmed;
		});
		trusted.command(BrowserChannels.searchSet, (search) => {
			const url = z.enum(SEARCH_ENGINES.map((engine) => engine.url)).parse(search);
			library({ ...library(), search: url });
		});
		trusted.commandWithEvent(BrowserChannels.bookmarksClear, async ({ sender }) => {
			const count = library().bookmarks.length;
			const confirmed = await confirmDeletion(
				sender,
				text()[count === 1 ? 'deleteBookmarksConfirm_one' : 'deleteBookmarksConfirm_other'].replace('{{count}}', String(count)),
				text().deleteBookmarksDetail
			);
			if (confirmed) {
				library({ ...library(), bookmarks: [] });
				rmSync(path.join(currentWorkspace().browser, `${BROWSER_FILES.library}.bak`), { force: true });
			}
			return confirmed;
		});
		trusted.commandWithEvent(BrowserChannels.bookmarksExport, async ({ sender }) => {
			const window = BrowserWindow.fromWebContents(sender);
			const options = { defaultPath: 'bookmarks.html', filters: [{ name: 'HTML', extensions: ['html'] }] };
			const result = await (window ? dialog.showSaveDialog(window, options) : dialog.showSaveDialog(options));
			if (result.canceled || !result.filePath) return false;
			writeFileSync(result.filePath, bookmarksHtml(library().bookmarks, bookmarkFolders()));
			return true;
		});
		trusted.query(BrowserChannels.passwordsStatus, () => ({
			available: passwordsAvailable(),
			count: countLogins(),
			keystore: keystoreName(),
			check: userCheck(),
			verified: userVerified(),
			primary: primaryState(),
			touchIdAvailable: process.platform === 'darwin' && systemPreferences.canPromptTouchID(),
		}));
		// Opens the saved passwords with the primary password, or Touch ID when null, then fills the
		// login picked in the tab the user was asked for.
		trusted.command(BrowserChannels.passwordsUnlock, async (password, id) => {
			const typed = z.string().max(1024).nullable().parse(password);
			const asked = targetId.optional().parse(id);
			if (typed === null) {
				if (!primaryState().touch) throw new Error('Touch ID is not set up for saved passwords.');
				await systemPreferences.promptTouchID('open your saved passwords').catch(() => {
					throw new Error('Touch ID did not confirm it is you.');
				});
				unlockWithTouch();
			} else unlockPrimary(typed);
			const tab = asked && findTab(asked);
			const pending = tab ? tab.pendingFill : undefined;
			if (!tab || !pending) return;
			tab.pendingFill = undefined;
			if (!tab.view.webContents.isDestroyed()) await fillLogin(tab, pending.id, pending.frame).catch(() => undefined);
		});
		trusted.command(BrowserChannels.passwordsLock, () => lockPasswords());
		trusted.command(BrowserChannels.passwordsPrimarySet, async (current, next, touch) => {
			const typed = z.string().max(1024).parse(current);
			const nextValue = z.string().max(1024).nullable().parse(next);
			const touchValue = z.boolean().parse(touch);
			if (!primaryState().set && userCheck() !== 'none') await verifyUser(typed);
			setPrimary(typed, nextValue, touchValue);
		});
		trusted.commandWithEvent(BrowserChannels.passwordsImport, async ({ sender }) => {
			const window = BrowserWindow.fromWebContents(sender);
			const options = {
				properties: ['openFile' as const],
				filters: [{ name: 'Passwords', extensions: ['csv'] }],
			};
			const result = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options));
			if (result.canceled || !result.filePaths[0]) return null;
			const file = result.filePaths[0];
			const added = importLogins(readFileSync(file, 'utf8'));
			// The exported file holds every password in plain text; once they are in the store it
			// is only a risk, so offer to move it to the bin (never deleted without asking).
			const offer = {
				type: 'question' as const,
				buttons: ['Keep the file', process.platform === 'win32' ? 'Move to Recycle Bin' : 'Move to Trash'],
				cancelId: 0,
				defaultId: 1,
				noLink: true,
				message: 'Move the exported password file to the bin?',
				detail: `${file}\n\nIt holds every password in plain text. Your passwords are now kept encrypted in Kucedr.`,
			};
			const answer = await (window ? dialog.showMessageBox(window, offer) : dialog.showMessageBox(offer));
			if (answer.response === 1) await shell.trashItem(file).catch(() => undefined);
			return added;
		});
		trusted.query(BrowserChannels.passwordsList, () => listLogins());
		trusted.commandWithEvent(BrowserChannels.passwordsClear, async ({ sender }) => {
			const confirmed = await confirmDeletion(
				sender,
				`Delete all ${countLogins()} saved passwords?`,
				'Every saved password is removed from this computer. This cannot be undone.'
			);
			if (confirmed) clearLogins();
			return confirmed;
		});
		trusted.command(BrowserChannels.passwordsOffer, (id, answer) => {
			const tab = findTab(targetId.parse(id));
			if (tab) answerOffer(tab, z.enum(['save', 'never', 'dismiss']).parse(answer));
		});
		trusted.query(BrowserChannels.passwordsNever, () => neverSites());
		trusted.command(BrowserChannels.passwordsNeverRemove, (site) => setNever(z.string().max(255).parse(site), false));
		trusted.command(BrowserChannels.passwordsUpdate, (loginId, change) =>
			updateLogin(z.string().max(64).parse(loginId), loginChangeSchema.parse(change))
		);
		// A single delete can be undone from Settings, so it does not ask first; clearing all still does.
		trusted.command(BrowserChannels.passwordsDelete, (loginId) => {
			deleteLogin(z.string().max(64).parse(loginId));
			return true;
		});
		trusted.command(BrowserChannels.passwordsRestore, () => restoreLogin());
		trusted.command(BrowserChannels.passwordsAdd, (change) => addLogin(loginChangeSchema.parse(change)));
		const secret = async (loginId: unknown, passphrase: unknown): Promise<string> => {
			await verifyUser(z.string().max(1024).optional().parse(passphrase));
			const login = secretFor(z.string().max(64).parse(loginId));
			if (!login) throw new Error('That saved password is no longer available.');
			const text = login.password.toString('utf8');
			login.password.fill(0);
			return text;
		};
		trusted.command(BrowserChannels.passwordsReveal, (loginId, passphrase) => secret(loginId, passphrase));
		// Copied in main, so the password never reaches the window; cleared after 30 seconds, or when
		// the app quits, unless something else was copied since.
		let copied = '';
		const uncopy = async (text: string): Promise<void> => {
			if (copied === text) copied = '';
			if (text && (await clipboard.readText()) === text) clipboard.clear();
		};
		trusted.command(BrowserChannels.passwordsCopy, async (loginId, passphrase) => {
			const text = await secret(loginId, passphrase);
			await clipboard.write([concealed(text)]);
			copied = text;
			setTimeout(() => void uncopy(text), 30_000).unref();
		});
		whenQuitting(() => void uncopy(copied));
		trusted.commandWithEvent(BrowserChannels.passwordsExport, async ({ sender }, passphrase) => {
			await verifyUser(z.string().max(1024).optional().parse(passphrase));
			const window = BrowserWindow.fromWebContents(sender);
			const warning = {
				type: 'warning' as const,
				buttons: ['Cancel', 'Export'],
				cancelId: 0,
				defaultId: 0,
				noLink: true,
				message: `Export ${countLogins()} saved passwords?`,
				detail: 'The file is not encrypted: anyone who can open it can read every password. Delete it once it has been imported.',
			};
			const answer = await (window ? dialog.showMessageBox(window, warning) : dialog.showMessageBox(warning));
			if (answer.response !== 1) return false;
			const options = { defaultPath: 'Kucedr Passwords.csv', filters: [{ name: 'CSV', extensions: ['csv'] }] };
			const result = await (window ? dialog.showSaveDialog(window, options) : dialog.showSaveDialog(options));
			if (result.canceled || !result.filePath) return false;
			writeFileSync(result.filePath, exportLogins(), { mode: 0o600 });
			return true;
		});
		trusted.query(BrowserChannels.addressesList, () => listAddresses());
		trusted.command(BrowserChannels.addressesSave, (id, values) =>
			saveAddress(z.string().max(64).nullable().parse(id), addressSchema.parse(values))
		);
		trusted.commandWithEvent(BrowserChannels.addressesDelete, async ({ sender }, id) => {
			const address = listAddresses().find((item) => item.id === z.string().max(64).parse(id));
			if (!address) throw new Error('That address is no longer saved.');
			const confirmed = await confirmDeletion(
				sender,
				`Delete the saved address${address.name ? ` for ${address.name}` : ''}?`,
				'It is removed from this computer. This cannot be undone.'
			);
			if (confirmed) deleteAddress(address.id);
			return confirmed;
		});
		// Saved passwords belong to direct tabs; private, Tor and proxy tabs never see them.
		trusted.command(BrowserChannels.passwordsMatch, (id) => {
			const tab = findTab(targetId.parse(id));
			return tab?.route === 'direct' ? matchLogins(tab.view.webContents.getURL()) : [];
		});
		trusted.command(BrowserChannels.passwordsFill, async (id, loginId) => {
			const tab = findTab(targetId.parse(id));
			if (!tab) throw new Error('This tab is closed.');
			if (tab.route !== 'direct') throw new Error('Saved passwords are not used in this tab.');
			await fillOrUnlock(tab, z.string().max(64).parse(loginId));
		});
		trusted.command(BrowserChannels.downloadAnswer, (id, answer) => {
			const wanted = z.string().uuid().parse(id);
			const workspace = currentWorkspace().id;
			const download = paneDownloads.find((item) => item.id === wanted && item.workspace.id === workspace);
			if (download) answerDownload(download, z.enum(['save', 'cancel', 'dismiss', 'show']).parse(answer));
		});
		trusted.command(BrowserChannels.loginAnswer, (id, request, credentials) => {
			const tab = findTab(targetId.parse(id));
			if (tab?.login?.id === z.number().parse(request))
				answerLogin(
					tab,
					z.object({ username: z.string().max(1024), password: z.string().max(4096) }).nullable().parse(credentials)
				);
		});
		trusted.command(BrowserChannels.permissionAnswer, (id, answer) => {
			const tab = findTab(targetId.parse(id));
			if (tab) answerPermission(tab, z.enum(['allow', 'block', 'dismiss']).parse(answer));
		});
		trusted.command(BrowserChannels.dangerContinue, (id) => {
			const tab = findTab(targetId.parse(id));
			if (tab) pass(tab);
		});
		trusted.query(BrowserChannels.connections, () => connections());
		trusted.command(BrowserChannels.connectionsSet, (value) => {
			connections(checkConnections(value));
		});
		vpnChanged.on('change', () => trusted.broadcast(BrowserChannels.vpnChanged, vpnStatus()));
		trusted.query(BrowserChannels.vpn, () => vpnStatus());
		trusted.query(BrowserChannels.vpnLocations, async () => [...((await vpnProvider()?.locations()) ?? [])]);
		trusted.command(BrowserChannels.vpnConnect, async (id) => {
			const provider = vpnProvider();
			if (!provider) throw new Error('No VPN provider is installed.');
			requireUnrestrictedNetwork();
			await provider.connect(z.string().min(1).max(100).parse(id));
		});
		trusted.command(BrowserChannels.vpnDisconnect, () => vpnProvider()?.disconnect());
		trusted.query(BrowserChannels.torFind, async () => (await findTor()) ?? null);
		trusted.query(BrowserChannels.cursor, () => getAgentCursor());
		trusted.command(BrowserChannels.cursorSet, (enabled) => setAgentCursor(z.boolean().parse(enabled)));
		trusted.query(BrowserChannels.reopenTabs, () => getReopenTabs());
		trusted.query(BrowserChannels.agentProfile, () => oldAgentProfile() !== undefined);
		trusted.command(BrowserChannels.agentProfileCarry, () => carryOver());
		// Moved to the bin after the user agrees; it holds the earlier sign-ins, so never kept silently.
		trusted.commandWithEvent(BrowserChannels.agentProfileDelete, async ({ sender }) => {
			const directory = oldAgentProfile();
			if (!directory) return true;
			const confirmed = await confirmDeletion(
				sender,
				'Move the earlier agent browser profile to the bin?',
				`${directory}\n\nIt holds the sign-ins and history of the browser the assistant used before the browser pane.`
			);
			if (confirmed) await shell.trashItem(directory);
			return confirmed;
		});
		trusted.command(BrowserChannels.reopenTabsSet, (enabled) => setReopenTabs(z.boolean().parse(enabled)));
		const watched = new WeakSet<WebContents>();
		trusted.commandWithEvent(BrowserChannels.view, ({ sender }, request) => {
			const next = viewSchema.parse(request);
			const tab = next ? findTab(next.targetId) : undefined;
			const window = BrowserWindow.fromWebContents(sender);
			const current = paneShown.get(sender);
			const lost = !current && window?.isFocused() === true && !sender.isFocused();
			let typing = lost;
			if (current && (current !== tab || next?.covered) && paneTabs.has(current.id)) {
				typing = current.view.webContents.isFocused();
				if (current.full)
					setTimeout(() => {
						if (current.full && !(paneShown.get(sender) === current && current.view.getVisible()))
							void leaveFullScreen(current);
					}, LAYOUT_MS);
				current.view.setVisible(false);
			}
			paneShown.delete(sender);
			const others = [...paneShown.keys()].filter((other) => paneShown.get(other) === tab);
			const taken = others.some((other) => BrowserWindow.fromWebContents(other)?.isVisible());
			if (!next || !tab || !window || (taken && !window.isFocused())) {
				if (typing) sender.focus();
				return;
			}
			for (const other of others) paneShown.delete(other);
			pane.width = next.width;
			pane.height = next.height;
			if (tab.host !== window) {
				if (tab.full) void leaveFullScreen(tab);
				window.contentView.addChildView(tab.view);
				tab.host = window;
			}
			const bounds = { x: next.x, y: next.y, width: next.width, height: next.height };
			if (tab.full) tab.full = bounds;
			else tab.view.setBounds(bounds);
			tab.view.setVisible(!next.covered);
			paneShown.set(sender, tab);
			if (!watched.has(sender)) {
				watched.add(sender);
				sender.once('destroyed', () => paneShown.delete(sender));
			}
			if (next.covered) {
				if (typing) sender.focus();
				return;
			}
			void wake(tab).catch(() => undefined);
			const wished = Date.now() - (wishes.get(sender) ?? 0) <= WISH_MS;
			wishes.delete(sender);
			if (wished || tab.keyboard || lost || tab.full) void tab.ready.then(() => tab.view.webContents.focus()).catch(() => undefined);
			else if (typing) sender.focus();
			tab.keyboard = false;
		});
	}
}
