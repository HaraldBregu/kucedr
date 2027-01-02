import { setTimeout as sleep } from 'node:timers/promises';
import type { Rectangle } from 'electron';
import type { BrowserRoute } from '../../../../../shared/browser';
import { wake } from '../../../../browser/wake';
import { matchLogins } from '../../../../browser/passwords';
import { fillOrUnlock } from '../../../../browser/unlock';
import { refuse } from '../../../../shield/refuse';
import { executionScope } from '../../../execution/scope';
import { act, type BrowserAct } from './act';
import { closeTab } from './close';
import { createTab } from './create';
import { cursor } from './cursor';
import { dismissAutofill } from './dismiss';
import { loaded } from './loaded';
import { answerLogin } from './login';
import { locate } from './locate';
import { connectedVia } from './prepare';
import { saveCapture, type CaptureKind } from './record';
import { findTab } from './find';
import { workspaceTabs } from './local';
import { acting, pane, paneDownloads, type BrowserTab } from './pane';
import { settle } from './settle';
import { shown } from './shown';
import { SNAPSHOT_SCRIPT } from './snapshot';
import { SNAPSHOT_MAX_TEXT } from './limits';

const FILLED = 'Captures are blocked on this page because a saved password was filled here. Reload the page or open another one first.';

export interface BrowserRun extends Omit<BrowserAct, 'kind'> {
	action:
		| 'status'
		| 'start'
		| 'stop'
		| 'tabs'
		| 'open'
		| 'focus'
		| 'close'
		| 'navigate'
		| 'snapshot'
		| 'screenshot'
		| 'pdf'
		| 'archive'
		| 'console'
		| 'act'
		| 'sign_in';
	kind?: BrowserAct['kind'];
	targetId?: string;
	url?: string;
	route?: BrowserRoute;
	back?: boolean;
	forward?: boolean;
	reload?: boolean;
	fullPage?: boolean;
	directory?: string;
	limit?: number;
	maxChars?: number;
	username?: string;
}

interface Capture {
	data: string;
}

export async function run(params: BrowserRun, signal?: AbortSignal, watch?: (tab: BrowserTab) => void): Promise<string> {
	const scope = executionScope.getStore();
	const mine = (tab: BrowserTab): boolean => tab.chat === scope?.sessionId;
	const free = (tab: BrowserTab): boolean => mine(tab) || !(tab.chat && acting.has(tab.chat));
	const latest = (tabs: BrowserTab[]): BrowserTab | undefined => tabs.sort((a, b) => a.order - b.order).at(-1);
	const list = (): { targetId: string; url: string; title: string; shown: boolean; mine: boolean; route?: BrowserRoute }[] => {
		const visible = shown();
		return workspaceTabs().map((tab) => ({
			targetId: tab.id,
			url: tab.pending?.entries[tab.pending.index]?.url ?? tab.view.webContents.getURL(),
			title: tab.pending?.entries[tab.pending.index]?.title ?? tab.view.webContents.getTitle(),
			shown: visible.includes(tab),
			mine: mine(tab),
			...(tab.route === 'direct' ? {} : { route: tab.route }),
		}));
	};
	const address = (value: string): string => {
		const parsed = new URL(value);
		if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
			throw new Error('Invalid URL: must be http or https');
		refuse(parsed);
		return parsed.toString();
	};
	const current = async (): Promise<BrowserTab> => {
		const all = workspaceTabs();
		const tab = params.targetId
			? findTab(params.targetId)
			: (latest(all.filter((candidate) => scope && candidate.owner === scope.runId)) ??
				shown().find(free) ??
				latest(all.filter(mine)) ??
				(all.length === 1 && free(all[0]) ? all[0] : undefined));
		if (!tab)
			throw new Error(
				params.targetId
					? `Unknown tab "${params.targetId}". Use action "tabs" to list open tabs.`
					: all.length
						? `No tab is on screen or belongs to this chat. Pass a targetId from these tabs: ${JSON.stringify(list())}`
						: 'No open tabs. Use action "open" with a url first.'
			);
		if (scope) {
			tab.owner = scope.runId;
			tab.chat = scope.sessionId;
		}
		watch?.(tab);
		if (tab.view.webContents.isCrashed() && params.action !== 'navigate' && params.action !== 'focus')
			throw new Error('This page crashed. Use action "navigate" with reload first.');
		tab.passed = undefined;
		tab.order = ++pane.order;
		answerLogin(tab, null);
		const rested = tab.resting;
		await wake(tab);
		// A page often brings itself up to date, or loads again, once it counts as seen; a screenshot sent just before that is never
		// answered. The page of a dev server that is starting tries again every second, so this ends between two tries.
		if (rested) await sleep(1500, undefined, { signal });
		return tab;
	};
	const page = async (): Promise<BrowserTab> => {
		const tab = await current();
		await loaded(tab, signal);
		return tab;
	};
	const describe = (tab: BrowserTab): string =>
		JSON.stringify({
			targetId: tab.id,
			url: tab.view.webContents.getURL(),
			title: tab.view.webContents.getTitle(),
			...(tab.route === 'direct' ? {} : { route: tab.route }),
			...(tab.blocked.length ? { blocked: tab.blocked.slice(-10) } : {}),
			...(paneDownloads.some((download) => download.targetId === tab.id && download.state === 'asking')
				? { note: 'A download from this tab waits for the user to agree in the browser pane. Tell the user, and keep this tab open: closing it cancels the download.' }
				: {}),
		});
	const capture = (tab: BrowserTab, clip?: Rectangle): Promise<Capture> => {
		const contents = tab.view.webContents;
		const zoom = contents.getZoomFactor();
		return contents.debugger.sendCommand('Page.captureScreenshot', {
			format: 'png',
			...(clip
				? {
						clip: { x: clip.x * zoom, y: clip.y * zoom, width: clip.width * zoom, height: clip.height * zoom, scale: 1 },
						captureBeyondViewport: true,
					}
				: {}),
		}) as Promise<Capture>;
	};
	const save = async (tab: BrowserTab, kind: CaptureKind, base64: string): Promise<string> => {
		const contents = tab.view.webContents;
		const saved = await saveCapture(
			kind,
			base64,
			{
				url: contents.getURL(),
				title: contents.getTitle(),
				route: tab.route,
				proxy: connectedVia.get(tab.partition),
				workspace: tab.workspace.id,
			},
			params.directory,
			signal
		);
		return JSON.stringify({ targetId: tab.id, ...saved });
	};

	switch (params.action) {
		case 'status':
			return JSON.stringify({ running: workspaceTabs().length > 0, tabs: list() });
		case 'start':
			if (!workspaceTabs().some(mine)) createTab(scope?.sessionId, scope?.runId);
			return JSON.stringify({ running: true, tabs: list() });
		case 'stop':
			for (const tab of workspaceTabs()) if (mine(tab) && tab.agent) closeTab(tab);
			return JSON.stringify({ running: workspaceTabs().length > 0, tabs: list() });
		case 'tabs':
			return JSON.stringify({ tabs: list() });
		case 'open': {
			if (!params.url) throw new Error('open requires a url.');
			const url = address(params.url);
			const tab = createTab(scope?.sessionId, scope?.runId, params.route);
			const contents = tab.view.webContents;
			try {
				await tab.ready;
				await settle(contents, () => void contents.loadURL(url).catch(() => undefined), signal);
			} catch (error) {
				closeTab(tab);
				throw error;
			}
			return describe(tab);
		}
		case 'focus': {
			const tab = await current();
			return JSON.stringify({
				targetId: tab.id,
				url: tab.view.webContents.getURL(),
				...(tab.route === 'direct' ? {} : { route: tab.route }),
			});
		}
		case 'close': {
			const tab = params.targetId
				? findTab(params.targetId)
				: latest(workspaceTabs().filter((candidate) => mine(candidate) && candidate.agent));
			if (!tab)
				throw new Error(
					params.targetId
						? `Unknown tab "${params.targetId}". Use action "tabs" to list open tabs.`
						: 'This chat has no tab the assistant opened. Only the user can close the other tabs.'
				);
			if (!mine(tab) || !tab.agent)
				throw new Error('The assistant did not open this tab in this chat, so only the user can close it.');
			closeTab(tab);
			return JSON.stringify({ closed: tab.id, tabs: list() });
		}
		case 'navigate': {
			const tab = await current();
			const contents = tab.view.webContents;
			const history = contents.navigationHistory;
			if (params.back) {
				if (history.canGoBack()) await settle(contents, () => history.goBack(), signal);
			} else if (params.forward) {
				if (history.canGoForward()) await settle(contents, () => history.goForward(), signal);
			} else if (params.reload) {
				await settle(contents, () => contents.reload(), signal);
			} else if (params.url) {
				const url = address(params.url);
				await settle(contents, () => void contents.loadURL(url).catch(() => undefined), signal);
			} else throw new Error('navigate requires url, back, forward, or reload.');
			return describe(tab);
		}
		case 'snapshot': {
			const tab = await page();
			const snapshot = (await tab.view.webContents.executeJavaScript(SNAPSHOT_SCRIPT, true)) as {
				title: string;
				text: string;
				elements: { tag: string; text?: string }[];
				elementsTruncated?: string;
			};
			const maxText = params.maxChars ?? SNAPSHOT_MAX_TEXT;
			// In a sealed case, what the agent read is kept as a capture too.
			if (tab.workspace.case)
				await save(tab, 'text', Buffer.from(`${snapshot.title}\n\n${snapshot.text}`).toString('base64'));
			return JSON.stringify({
				targetId: tab.id,
				url: tab.view.webContents.getURL(),
				...(tab.route === 'direct' ? {} : { route: tab.route }),
				title: snapshot.title,
				text: snapshot.text.slice(0, maxText),
				textTruncated: snapshot.text.length > maxText,
				elements: tab.filled
					? snapshot.elements.map((element) => (element.tag === 'input' ? { ...element, text: undefined } : element))
					: snapshot.elements,
				elementsTruncated: snapshot.elementsTruncated,
			});
		}
		case 'screenshot': {
			const tab = await page();
			if (tab.filled) throw new Error(FILLED);
			await cursor(tab, 'clear');
			let shot: Capture;
			if (params.ref) {
				await locate(tab, params.ref, params.timeoutMs, signal);
				const clip = (await tab.view.webContents.executeJavaScript(
					`(() => {
						const rect = document.querySelector('[data-agent-ref="${params.ref}"]').getBoundingClientRect();
						return { x: rect.left + scrollX, y: rect.top + scrollY, width: rect.width, height: rect.height };
					})()`,
					true
				)) as Rectangle;
				shot = await capture(tab, clip);
			} else if (params.fullPage) {
				const { cssContentSize } = (await tab.view.webContents.debugger.sendCommand(
					'Page.getLayoutMetrics'
				)) as { cssContentSize: { width: number; height: number } };
				shot = await capture(tab, { x: 0, y: 0, width: cssContentSize.width, height: cssContentSize.height });
			} else shot = await capture(tab);
			return save(tab, params.ref ? 'screenshot-element' : params.fullPage ? 'screenshot-full' : 'screenshot', shot.data);
		}
		case 'pdf': {
			const tab = await current();
			if (tab.filled) throw new Error(FILLED);
			const data = await tab.view.webContents.printToPDF({});
			return save(tab, 'pdf', data.toString('base64'));
		}
		case 'archive': {
			const tab = await current();
			if (tab.filled) throw new Error(FILLED);
			const { data } = (await tab.view.webContents.debugger.sendCommand('Page.captureSnapshot', {
				format: 'mhtml',
			})) as { data: string };
			return save(tab, 'archive', Buffer.from(data).toString('base64'));
		}
		case 'console': {
			const tab = await current();
			return JSON.stringify({
				targetId: tab.id,
				...(tab.route === 'direct' ? {} : { route: tab.route }),
				messages: tab.logs.slice(-(params.limit ?? 50)),
			});
		}
		case 'act': {
			if (!params.kind) throw new Error('act requires a kind (click, type, press, ...).');
			const tab = await page();
			await dismissAutofill(tab);
			const result = await act(tab, { ...params, kind: params.kind }, signal).finally(() => dismissAutofill(tab));
			return JSON.stringify({ result, ...(tab.route === 'direct' ? {} : { route: tab.route }) });
		}
		// Kucedr fills a login the user saved, after the user approved the call; the model gets the
		// username only, never the password, and scripts are blocked on the page afterwards.
		case 'sign_in': {
			if (!params.url) throw new Error('sign_in requires url, the address of the sign-in page.');
			const site = new URL(address(params.url)).origin;
			const tab = await current();
			if (tab.route !== 'direct') throw new Error('Saved logins are used in normal tabs only, not in private, Tor or proxy tabs.');
			const shownUrl = tab.view.webContents.getURL();
			const logins = matchLogins(shownUrl);
			if (!logins.length)
				throw new Error('No saved login for this site. Ask the user to sign in in the pane, or to save the login first.');
			if (new URL(shownUrl).origin !== site)
				throw new Error(`This tab is on ${new URL(shownUrl).origin}, not on ${site}. Pass the address of the page the tab shows.`);
			const login = params.username ? logins.find((item) => item.username === params.username) : logins[0];
			if (!login)
				throw new Error('No saved login with that username here. Leave username out to use the first saved login, or ask the user which one to use.');
			await dismissAutofill(tab);
			await fillOrUnlock(tab, login.id).finally(() => dismissAutofill(tab));
			return JSON.stringify({
				targetId: tab.id,
				username: login.username,
				filled: !tab.pendingFill,
				note: tab.pendingFill
					? tab.pendingFill.asked
						? 'The saved passwords are locked; the user was asked for the primary password, and the login is filled once they enter it.'
						: 'The saved passwords are locked, and no window shows this tab now. The user is asked for the primary password as soon as the browser shows it, so tell them to open the browser on this tab; the login is filled once they enter the password.'
					: 'Filled by Kucedr. Submit the form with act (click the sign-in button or press Enter).',
			});
		}
	}
}
