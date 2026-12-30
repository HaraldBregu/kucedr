import { webContents, WebContentsView, type WebContents } from 'electron';
import type { BrowserRoute } from '../../../../../shared/browser';
import { BrowserChannels } from '../../../../../shared/ipc_channels_definitions';
import { visit } from '../../../../browser/visit';
import { isPrivacyEnabled } from '../../../../privacy/state';
import { VaultError } from '../../../../vault/error';
import { webrtc } from '../../../../shield/webrtc';
import { cosmetic } from '../../../../shield/cosmetic';
import { tracker } from '../../../../shield/tracker';
import { block } from './block';
import { resetAutofill } from './autofill';
import { watchMouseButtons } from './buttons';
import { drop, readCapture } from './capture';
import { showPageMenu } from './context';
import { driven } from './driven';
import { favicon } from './favicon';
import { fillWindow } from './fill';
import { answerPermission } from './answer';
import { pane, paneDownloads, paneEvents, paneShown, paneTabs, type BrowserTab } from './pane';
import { vpnChanged } from '../../../../vpn/state';
import { prepare, vpnBroken } from './prepare';
import { answerDownload } from './release';
import { disguise } from './disguise';
import { attachFrames } from './frames';
import { focus } from './focus';
import { free } from './free';
import { gesture } from './gesture';
import { kin } from './kin';
import { watchKeys } from './keys';
import { leaveFullScreen } from './leave';
import { workspaceTabs } from './local';
import { answerLogin } from './login';
import { openMail } from './mail';
import { opens } from './opens';
import { tabFor } from './owner';
import { popup } from './popup';
import { raise } from './raise';
import { top } from './top';
import { spawn } from './spawn';
import { wipe } from './wipe';
import { words } from './words';
import { zoom } from './zoom';
import { currentWorkspace } from '../../../../workspaces/current';
import { workspaceRoute } from '../../../../workspaces/route';
import { workspaceScope } from '../../../../workspaces/scope';
import { isAnonymous } from '../../../session/session_is_anonymous';
import { CONSOLE_BUFFER_MAX } from './limits';
import { phrase } from '../../../../phrase';

const PAGE = /^(https?:|blob:|about:blank)/i;
const PRESS = /^(mouseDown|rawKeyDown|keyDown|gestureTap|touchEnd)$/;
const PINCH_MAX = 4;
const TABS_MAX = 50;
let disposable = 0;
let logins = 0;

// Direct tabs share the profile with the user's logins. Every other tab gets its own in-memory
// profile (shared only with the tabs and popups opened from it), wiped when its last tab closes.
export function createTab(
	chat?: string,
	owner?: string,
	route: BrowserRoute = chat !== undefined && isAnonymous(currentWorkspace().sessions, chat) && workspaceRoute(currentWorkspace().id) === 'direct'
		? 'private'
		: workspaceRoute(currentWorkspace().id),
	partition = route === 'direct' ? currentWorkspace().partition : `${route}-${++disposable}`,
	guest?: WebContents
): BrowserTab {
	const workspace = currentWorkspace();
	const prepared = prepare(partition, route);
	const view = new WebContentsView({
		...(guest ? { webContents: guest } : {}),
		webPreferences: {
			partition,
			sandbox: true,
			contextIsolation: true,
			nodeIntegration: false,
			focusOnNavigation: false,
			...(route === 'tor' ? { disableBlinkFeatures: 'SharedWorker' } : {}),
		},
	});
	view.webContents.debugger.attach('1.3');
	const ready =
		route === 'tor'
			? Promise.all([prepared, disguise(view.webContents)]).then(() => undefined)
			: prepared;
	view.setBounds({ x: 0, y: 0, width: pane.width, height: pane.height });
	const tab: BrowserTab = {
		id: `t${pane.next++}`,
		view,
		logs: [],
		route,
		partition,
		ready,
		blocked: [],
		trackers: 0,
		chat,
		owner,
		agent: owner !== undefined,
		order: ++pane.order,
		position: ++pane.position,
		workspace,
		used: Date.now(),
		resting: false,
		guest: guest !== undefined,
	};
	// Saved passwords and form history are offered in direct tabs only, frames included.
	if (route === 'direct') attachFrames(tab);
	const contents = view.webContents;
	const changed = (): void => {
		paneEvents.emit('change');
	};
	tab.ready.catch((error: unknown) => {
		tab.error = error instanceof Error ? error.message : String(error);
		changed();
	});
	const routed = (): boolean => isPrivacyEnabled() || route === 'tor' || route === 'proxy' || route === 'vpn';
	contents.setWebRTCIPHandlingPolicy(webrtc(routed()));
	focus(tab);
	contents.on('devtools-closed', () => focus(tab));
	contents.setVisualZoomLevelLimits(1, PINCH_MAX).catch(() => undefined);
	const crowded = (): boolean => workspaceScope.run(workspace, workspaceTabs).length >= TABS_MAX;
	contents.setWindowOpenHandler(({ url, disposition, referrer }) => {
		const separate =
			disposition === 'new-window' &&
			opens({
				route,
				agent: tab.agent === true || driven(tab),
				open: tab.popup !== undefined && !tab.popup.isDestroyed(),
				touched: tab.touched,
				top: top(contents),
				url,
			});
		const load = route === 'tor' ? undefined : { httpReferrer: referrer };
		if (/^https?:/i.test(url) && tracker(new URL(url).hostname, 'popup', top(contents))) {
			block(tab, url, 'tracker');
		} else if (url && !PAGE.test(url)) {
			openMail(tab, url);
		} else if (!separate && crowded() && !gesture(tab)) {
			if (!tab.blocked.some((item) => item.reason === 'popup')) block(tab, url, 'popup');
		} else {
			if (crowded()) tab.touched = undefined;
			if (disposition !== 'background-tab' && !routed())
				return {
					action: 'allow',
					outlivesOpener: !separate,
					overrideBrowserWindowOptions: { webPreferences: { focusOnNavigation: separate } },
					createWindow: (options) => {
						const { webContents: guest } = options as { webContents?: WebContents };
						return separate && guest ? popup(tab, options) : spawn(tab, url, { guest, load });
					},
				};
			if (/^(https?|blob):/i.test(url)) spawn(tab, url, { background: disposition === 'background-tab' && !driven(tab), load });
		}
		return { action: 'deny' };
	});
	contents.on('focus', () => {
		if (tab.host && !tab.host.isDestroyed()) tab.host.webContents.send(BrowserChannels.held, null);
	});
	contents.on('input-event', (_event, input) => {
		if (PRESS.test(input.type) && !driven(tab)) tab.touched = Date.now();
	});
	contents.on('will-navigate', (event, url) => {
		if (PAGE.test(url)) return;
		event.preventDefault();
		openMail(tab, url);
	});
	contents.on('will-prevent-unload', (event) => event.preventDefault());
	contents.on('console-message', (event) => {
		if (workspaceScope.run(workspace, () => readCapture(tab, event.message)) || tab.filled) return;
		tab.logs.push(`[${event.level}] ${event.message}`);
		if (tab.logs.length > CONSOLE_BUFFER_MAX) tab.logs.shift();
	});
	// Whether the user, and not the assistant, went to the page: decided when its load starts, as the page can take longer than the
	// assistant's click. A load no page asked for comes from the toolbar or the menu, except the first one of a tab a page opened.
	// What a page does by itself belongs to who opened it.
	let own = owner === undefined;
	let first = true;
	const byUser = (from: BrowserTab): boolean => gesture(from) || (own && free(from));
	contents.on('did-start-navigation', (event) => {
		if (event.isMainFrame && event.initiator) raise(tab, event.initiator);
		if (!event.isMainFrame || event.isSameDocument || !PAGE.test(event.url)) return;
		own = event.initiator
			? byUser(tabFor(webContents.fromFrame(event.initiator)) ?? tab)
			: !driven(tab) && !(first && tab.source !== undefined && owner !== undefined);
		first = false;
		tab.blocked.length = 0;
		tab.trackers = 0;
		tab.danger = undefined;
		tab.error = route === 'vpn' && vpnBroken(partition) ? phrase('vpnDown') : undefined;
		tab.refused = undefined;
		tab.pointer = undefined;
		tab.login = undefined;
		resetAutofill(tab);
		changed();
	});
	let site = '';
	contents.on('page-favicon-updated', (_event, icons) => {
		const icon = icons.find((candidate) => /^https?:|^data:/i.test(candidate));
		if (!icon) return;
		const page = site;
		void tab.ready
			.then(() => (contents.isDestroyed() ? undefined : favicon(contents.session, icon, page || 'null')))
			.then((data) => {
				if (!data || contents.isDestroyed() || site !== page) return;
				tab.icon = data;
				changed();
			})
			.catch(() => undefined);
	});
	contents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
		if (!isMainFrame || code === -3) return;
		tab.error = description || phrase('pageError', { code });
		tab.keyboard = false;
		tab.icon = undefined;
		site = '';
		changed();
	});
	contents.on('render-process-gone', (_event, { reason }) => {
		if (reason === 'clean-exit') return;
		tab.error = words().crashed;
		changed();
	});
	contents.on('login', (event, details, auth, answer) => {
		const mainFrame = 'isMainFrame' in details && details.isMainFrame === true;
		if (auth.isProxy || !mainFrame || !tab.chat || driven(tab)) return;
		event.preventDefault();
		answerLogin(tab, null);
		tab.login = { id: ++logins, origin: new URL(details.url).origin, answer };
		changed();
	});
	contents.on('found-in-page', (_event, { activeMatchOrdinal, matches }) => {
		if (tab.searched === undefined) return;
		tab.found = { active: activeMatchOrdinal, matches };
		changed();
	});
	contents.on('context-menu', (_event, params) => showPageMenu(tab, params));
	contents.on('enter-html-full-screen', () =>
		free(tab) && view.getVisible() ? fillWindow(tab) : void leaveFullScreen(tab)
	);
	contents.on('zoom-changed', (_event, direction) => zoom(tab, direction));
	for (const name of [
		'did-start-loading',
		'did-stop-loading',
		'did-navigate',
		'did-navigate-in-page',
		'page-title-updated',
		'audio-state-changed',
	] as const)
		contents.on(name as 'did-stop-loading', changed);
	// History keeps the user's own browsing in direct tabs only.
	const record = (url: string, title?: string): void => {
		if (route !== 'direct' || !paneTabs.has(tab.id) || (tab.chat && isAnonymous(workspace.sessions, tab.chat))) return;
		try {
			workspaceScope.run(workspace, () => visit(url, title));
		} catch (error) {
			if (!(error instanceof VaultError)) throw error;
		}
	};
	contents.on('did-navigate', (_event, url, code) => {
		const origin = /^https?:/i.test(url) ? new URL(url).origin : '';
		if (origin !== site) tab.icon = undefined;
		site = origin;
		if (origin)
			void contents.insertCSS(cosmetic(new URL(url).hostname), { cssOrigin: 'user' }).catch(() => undefined);
		tab.refused = /^https?:/i.test(url) && (code === 403 || code === 429);
		tab.granted = undefined;
		tab.filled = false;
		tab.pendingFill = undefined;
		tab.scripted = false;
		if (!kin(tab).length) tab.family = undefined;
		answerPermission(tab, 'dismiss');
		if (own) record(url);
	});
	contents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
		if (!isMainFrame) return;
		own = byUser(tab);
		if (own) record(url);
	});
	contents.on('page-title-updated', (_event, title) => {
		if (!driven(tab)) record(contents.getURL(), title);
	});
	watchMouseButtons(contents);
	watchKeys(tab);
	// Alt+Left and Alt+Right move the tab when the page has the keyboard (Windows and Linux; on
	// macOS ⌘[ and ⌘] reach the tab through the app menu).
	contents.on('before-input-event', (event, input) => {
		if (process.platform === 'darwin' || input.type !== 'keyDown' || !input.alt || input.control || input.meta) return;
		const history = contents.navigationHistory;
		if (input.key === 'ArrowLeft' && history.canGoBack()) history.goBack();
		else if (input.key === 'ArrowRight' && history.canGoForward()) history.goForward();
		else return;
		event.preventDefault();
	});
	const vpnWatch = (): void => {
		tab.error = vpnBroken(partition) ? phrase('vpnDown') : undefined;
		changed();
	};
	if (route === 'vpn') vpnChanged.on('change', vpnWatch);
	contents.once('destroyed', () => {
		vpnChanged.off('change', vpnWatch);
		drop(tab);
		paneTabs.delete(tab.id);
		for (const [sender, shown] of paneShown) if (shown === tab) paneShown.delete(sender);
		if (tab.popup && !tab.popup.isDestroyed()) tab.popup.close();
		for (const download of [...paneDownloads])
			if (download.targetId === tab.id && download.state === 'asking') answerDownload(download, 'cancel');
		answerPermission(tab, 'dismiss');
		if (route !== 'direct') wipe(partition);
		changed();
	});
	paneTabs.set(tab.id, tab);
	changed();
	return tab;
}
