import type { BrowserContext, Frame, Page, Request } from 'playwright-core';
import { z } from 'zod';
import { BROWSER_ROUTES } from '../../../../shared/browser';
import { dangerous } from '../../../shield/dangerous';
import { ONION_RULES } from '../../../shield/onion';
import { refuse } from '../../../shield/refuse';
import { sinkhole } from '../../../shield/sinkhole';
import { strip } from '../../../shield/strip';
import { verdict, type ShieldRequest } from '../../../shield/verdict';
import { webrtc } from '../../../shield/webrtc';
import { publicUrl } from '../../../public';
import { matchLogins } from '../../../browser/passwords';
import { currentWorkspace } from '../../../workspaces/current';
import { workspaceRoute } from '../../../workspaces/route';
import { requireUnrestrictedNetwork } from '../../../privacy/state';
import { builtinCapability, type ToolCapability } from '../../execution/capability';
import { executionScope } from '../../execution/scope';
import { mediaAccess } from '../../permissions/media_access';
import { tool } from '../tool';
import { runBrowserPageOperation } from './browser_abort';
import { observe } from './browser/observe';
import { saveCapture, type CaptureKind } from './browser/record';
import { bail } from './browser/bail';
import { run } from './browser/run';
import { secret } from './browser/secret';
import { browserSession, browserSessions, type BrowserSession } from './browser/session';
import { SNAPSHOT_SCRIPT } from './browser/snapshot';
import { BROWSER_TIMEOUT_MS as DEFAULT_TIMEOUT_MS, CONSOLE_BUFFER_MAX, SNAPSHOT_MAX_TEXT } from './browser/limits';

const ACTIONS = [
	'status',
	'start',
	'stop',
	'tabs',
	'open',
	'focus',
	'close',
	'navigate',
	'snapshot',
	'screenshot',
	'pdf',
	'archive',
	'console',
	'act',
	'sign_in',
] as const;

const ACT_KINDS = [
	'click',
	'type',
	'press',
	'hover',
	'drag',
	'select',
	'fill',
	'wait',
	'evaluate',
	'scroll',
] as const;

const DISABLED_FEATURES = [
	'AvoidUnnecessaryBeforeUnloadCheckSync',
	'DestroyProfileOnBrowserClose',
	'DialMediaRouteProvider',
	'GlobalMediaControls',
	'HttpsUpgrades',
	'LensOverlay',
	'MediaRouter',
	'PaintHolding',
	'ThirdPartyStoragePartitioning',
	'BlockOriginHeaderModificationOnRedirect',
	'AvoidCorsURLLoaderRestartOnRedirect',
	'Translate',
	'AutoDeElevate',
	'OptimizationHints',
	'NetworkTimeServiceQuerying',
	'AimEnabled',
	'msForceBrowserSignIn',
	'msEdgeUpdateLaunchServicesPreferredVersion',
	'AutofillServerCommunication',
];

function needed(input: Record<string, unknown>): ToolCapability | undefined {
	const known = builtinCapability('use_web_browser', input);
	if (!known || input.action !== 'sign_in' || !URL.canParse(String(input.url))) return known;
	const url = new URL(String(input.url)).origin;
	const login = input.username ? undefined : matchLogins(url)[0];
	return { ...known, asks: { url, ...(login ? { username: login.username } : {}) } };
}

const pageOwners = new WeakMap<Page, string>();

function trackPage(page: Page, session: BrowserSession = browserSession()): string {
	const id = `t${session.nextTabId++}`;
	session.pages.set(id, page);
	session.consoleLogs.set(id, []);
	page.on('console', (msg) => {
		const logs = session.consoleLogs.get(id);
		if (!logs) return;
		logs.push(`[${msg.type()}] ${msg.text()}`);
		if (logs.length > CONSOLE_BUFFER_MAX) logs.shift();
	});
	page.on('close', () => {
		session.pages.delete(id);
		session.consoleLogs.delete(id);
	});
	if (process.platform === 'win32')
		page.on('request', (request) => {
			if (request.redirectedFrom() && dangerous(new URL(request.url()).hostname)) void page.close().catch(() => undefined);
		});
	return id;
}

// The first page of a new tab is asked for before Playwright has the frame it opens in.
function frameOf(request: Request): Frame | undefined {
	try {
		return request.frame();
	} catch (error) {
		if (!request.isNavigationRequest()) throw error;
		return undefined;
	}
}

async function ensureStarted(signal?: AbortSignal): Promise<BrowserContext> {
	signal?.throwIfAborted();
	requireUnrestrictedNetwork();
	const session = browserSession();
	if (session.closed) throw new Error('Browser run has ended.');
	if (session.context) return session.context;
	if (!session.starting) {
		session.starting = import('playwright-core').then(({ chromium }) => chromium.launchPersistentContext('', {
			channel: 'chrome',
			headless: true,
			viewport: null,
			timeout: DEFAULT_TIMEOUT_MS,
			chromiumSandbox: true,
			args: [
				`--host-resolver-rules=${process.platform === 'win32' ? ONION_RULES : `${ONION_RULES}, ${sinkhole()}`}`,
				`--webrtc-ip-handling-policy=${webrtc(false)}`,
				`--disable-features=${DISABLED_FEATURES.join(',')}`,
				'--disable-blink-features=WebBluetooth,Serial',
			],
		})).then(async (launched) => {
			if (session.closed || signal?.aborted) {
				await launched.close();
				signal?.throwIfAborted();
				throw new Error('Browser run has ended.');
			}
			launched.setDefaultTimeout(DEFAULT_TIMEOUT_MS);
			await launched.route('**/*', async (route) => {
				const request = route.request();
				let navigation = false;
				let allowed: boolean;
				try {
					const frame = request.serviceWorker() ? undefined : frameOf(request);
					const opening = !frame && request.isNavigationRequest();
					navigation = request.isNavigationRequest() && request.method() === 'GET' && !frame?.parentFrame();
					const body = request.postDataBuffer();
					allowed = await shielded(
						{
							url: request.url(),
							method: request.method(),
							resourceType: opening ? 'popup' : navigation ? 'mainFrame' : request.resourceType(),
							uploadData: body ? [{ bytes: body }] : undefined,
						},
						opening ? request.headers().referer : frame?.page().url()
					);
				} catch {
					allowed = false;
				}
				const location = allowed && navigation ? strip(request.url()) : undefined;
				await (
					!allowed
						? route.abort('blockedbyclient')
						: location
							? route.fulfill({ status: 307, headers: { location } })
							: route.continue()
				).catch(() => undefined);
			});
			// Playwright does not see the first load of some tabs, such as one opened by a middle click, nor stops a redirect: Chrome
			// itself holds every page load until its address is checked.
			const loads = await launched.browser()!.newBrowserCDPSession();
			loads.on('Fetch.requestPaused', ({ requestId, request }) => {
				const uploadData = request.postDataEntries?.map(({ bytes }) => ({ bytes: Buffer.from(bytes ?? '', 'base64') }));
				void shielded({ url: request.url, method: request.method, resourceType: 'mainFrame', uploadData }, undefined)
					.catch(() => false)
					.then((allowed) =>
						allowed
							? loads.send('Fetch.continueRequest', { requestId })
							: loads.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
					)
					.catch(() => undefined);
			});
			await loads.send('Fetch.enable', { patterns: [{ urlPattern: '*', resourceType: 'Document' }] });
			await launched.routeWebSocket(/.*/, async (socket) => {
				const allowed = await shielded(
					{ url: socket.url(), method: 'GET', resourceType: 'webSocket' },
					undefined
				).catch(() => false);
				if (allowed) socket.connectToServer();
				else await socket.close().catch(() => undefined);
			});
			session.context = launched;
			launched.on('page', (page) => {
				if (![...session.pages.values()].includes(page)) trackPage(page, session);
				void page.opener().then((opener) => {
					const owner = opener && pageOwners.get(opener);
					if (owner) pageOwners.set(page, owner);
				}, () => undefined);
			});
			launched.on('request', (request) => {
				if (!request.redirectedFrom() || !request.isNavigationRequest()) return;
				const frame = frameOf(request);
				void shielded(
					{
						url: request.url(),
						method: request.method(),
						resourceType: frame?.parentFrame() ? request.resourceType() : 'mainFrame',
					},
					frame?.page().url()
				)
					.then(async (allowed) => {
						if (allowed) return;
						while (!frameOf(request)) await launched.waitForEvent('page', { timeout: 0 });
						await request.frame().page().close();
					})
					.catch(() => undefined);
			});
			launched.on('close', () => {
				session.context = null;
				session.pages.clear();
				session.consoleLogs.clear();
			});
			for (const page of launched.pages()) trackPage(page, session);
			return launched;
		}, (cause: unknown) => {
			signal?.throwIfAborted();
			const detail = cause instanceof Error ? cause.message : String(cause);
			throw new Error(
				`Browser automation could not start Google Chrome. Make sure Chrome is installed, permitted by system policy, and able to write to the Kucedr profile.\n${detail}`,
				{ cause }
			);
		}).finally(() => { session.starting = undefined; });
	}
	const launched = await session.starting;
	signal?.throwIfAborted();
	return launched;
}

async function saveFrom(
	id: string,
	page: Page,
	kind: CaptureKind,
	base64: string,
	directory?: string,
	signal?: AbortSignal
): Promise<string> {
	const captured = { url: page.url(), title: await page.title(), route: 'direct' as const, workspace: currentWorkspace().id };
	return JSON.stringify({ targetId: id, ...(await saveCapture(kind, base64, captured, directory, signal)) });
}

function getPage(targetId?: string): { id: string; page: Page } {
	const { pages } = browserSession();
	if (targetId) {
		const page = pages.get(targetId);
		if (!page) throw new Error(`Unknown tab "${targetId}". Use action "tabs" to list open tabs.`);
		return { id: targetId, page };
	}
	const entries = [...pages.entries()];
	const owner = executionScope.getStore()?.ownerId;
	const last =
		entries.filter(([, page]) => pageOwners.get(page) === owner).at(-1) ??
		(entries.length === 1 ? entries[0] : undefined);
	if (!last)
		throw new Error(
			entries.length
				? 'Several tabs are open and none was opened by this chat. Pass a targetId from action "tabs".'
				: 'No open tabs. Use action "open" with a url first.'
		);
	return { id: last[0], page: last[1] };
}

async function shielded(request: ShieldRequest, top: string | undefined): Promise<boolean> {
	if (verdict(request, false, top)) return false;
	return publicUrl(request.url.replace(/^ws(s?):/i, 'http$1:')).then(() => true, () => false);
}

async function assertHttpUrl(url: string): Promise<string> {
	const parsed = new URL(url);
	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
		throw new Error('Invalid URL: must be http or https');
	refuse(parsed);
	await publicUrl(parsed.toString());
	return parsed.toString();
}

function refSelector(ref: string): string {
	if (!/^e\d+$/.test(ref)) throw new Error(`Invalid ref "${ref}". Refs look like "e12" from snapshot output.`);
	return `[data-agent-ref="${ref}"]`;
}


async function tabList(signal?: AbortSignal): Promise<{ targetId: string; url: string; title: string }[]> {
	const list: { targetId: string; url: string; title: string }[] = [];
	for (const [targetId, page] of browserSession().pages) {
		signal?.throwIfAborted();
		list.push({ targetId, url: page.url(), title: await page.title().catch(() => '') });
	}
	return list;
}

async function runAct(params: {
	kind: (typeof ACT_KINDS)[number];
	targetId?: string;
	ref?: string;
	text?: string;
	key?: string;
	values?: string[];
	fields?: { ref: string; value: string }[];
	startRef?: string;
	endRef?: string;
	submit?: boolean;
	doubleClick?: boolean;
	button?: 'left' | 'right' | 'middle';
	fn?: string;
	timeMs?: number;
	selector?: string;
	loadState?: 'load' | 'domcontentloaded' | 'networkidle';
	timeoutMs?: number;
	direction?: 'up' | 'down' | 'left' | 'right';
	amount?: number;
}, signal?: AbortSignal): Promise<string> {
	if (secret(params))
		throw new Error('Blocked: the action contains a stored key or token, which must not be given to a page.');
	const { page } = getPage(params.targetId);
	return runBrowserPageOperation(page, signal, async () => {
		const timeout = params.timeoutMs;
		const locator = (ref: string) => page.locator(refSelector(ref));
		const requireRef = (): string => {
			if (!params.ref) throw new Error(`act "${params.kind}" requires a ref from snapshot output.`);
			return params.ref;
		};

		switch (params.kind) {
		case 'click':
			await locator(requireRef()).click({
				button: params.button,
				clickCount: params.doubleClick ? 2 : 1,
				timeout,
			});
			return 'clicked';
		case 'type': {
			const target = locator(requireRef());
			await target.fill(params.text ?? '', { timeout });
			if (params.submit) await target.press('Enter', { timeout });
			return 'typed';
		}
		case 'press':
			if (!params.key) throw new Error('act "press" requires a key (e.g. "Enter", "Tab").');
			await page.keyboard.press(params.key);
			return `pressed ${params.key}`;
		case 'hover':
			await locator(requireRef()).hover({ timeout });
			return 'hovered';
		case 'drag':
			if (!params.startRef || !params.endRef)
				throw new Error('act "drag" requires startRef and endRef.');
			await locator(params.startRef).dragTo(locator(params.endRef), { timeout }).catch(async (error: unknown) => {
				await page.mouse.move(-1, -1).then(() => page.mouse.up()).catch(() => undefined);
				throw error;
			});
			return 'dragged';
		case 'select': {
			if (!params.values?.length) throw new Error('act "select" requires values.');
			const selected = await locator(requireRef()).selectOption(params.values, { timeout });
			return `selected ${JSON.stringify(selected)}`;
		}
		case 'fill': {
			if (!params.fields?.length) throw new Error('act "fill" requires fields: [{ref, value}].');
			for (const field of params.fields) {
				await locator(field.ref).fill(field.value ?? '', { timeout });
			}
			return `filled ${params.fields.length} field(s)`;
		}
		case 'wait':
			if (params.selector) await page.waitForSelector(params.selector, { timeout });
			else if (params.loadState) await page.waitForLoadState(params.loadState, { timeout });
			else await page.waitForTimeout(params.timeMs ?? 1_000);
			return 'waited';
		case 'scroll': {
			if (params.ref) {
				await locator(params.ref).scrollIntoViewIfNeeded({ timeout });
				return `scrolled to ${params.ref}`;
			}
			const direction = params.direction ?? 'down';
			const vertical = direction === 'up' || direction === 'down';
			const [width, height] = (await page.evaluate('[innerWidth, innerHeight]')) as [number, number];
			const delta = (vertical ? height : width) * (params.amount ?? 1) * (direction === 'up' || direction === 'left' ? -1 : 1);
			await page.mouse.move(width / 2, height / 2);
			await page.mouse.wheel(vertical ? 0 : delta, vertical ? delta : 0);
			return `scrolled ${direction}`;
		}
		case 'evaluate': {
			if (!params.fn) throw new Error('act "evaluate" requires fn (a JS expression or function).');
				const fn = params.fn;
			const result = await page
				.evaluate(`(() => { const value = (${fn}\n); return typeof value === 'function' ? value() : value; })()`)
				.catch((error: unknown) => {
					if (!(error instanceof Error) || !error.message.includes('SyntaxError')) throw error;
					return page.evaluate(fn);
				});
				return JSON.stringify(result) ?? 'undefined';
			}
		}
	});
}

export const useWebBrowserTool = tool({
	id: 'use_web_browser',
	category: 'web',
	name: 'Use web browser',
	description:
		"Drive the browser pane beside the chat for interactive web tasks: sign-ins, clicks, forms, scrolling, screenshots, PDFs, full-page archives (MHTML) and pages that need JavaScript. Heavier than fetch_web_page, so prefer that for plain reading. Flow: snapshot for element refs, act on refs, snapshot again; refs change after navigation or the user's input. Without a targetId, actions go to the tab this reply last used, else the tab on screen (\"this page\"), else this chat's last tab. screenshot, pdf and archive return a SHA-256 and a record file saved beside them; cite captures by path. On a sign-in page, sign_in with that page's url fills a saved login after the user approves, without showing you the password; then submit with act. Close only tabs you opened.",
	inputSchema: z.object({
		action: z.enum(ACTIONS).describe('Browser command to run.'),
		targetId: z
			.string()
			.optional()
			.describe('Tab id from "tabs" output, which marks the tab on screen ("shown") and this chat\'s tabs ("mine").'),
		url: z.string().optional().describe('URL for open/navigate; sign_in: address of the sign-in page the tab shows, which the user sees with the request.'),
		route: z
			.enum(BROWSER_ROUTES)
			.optional()
			.describe(
				'open: how the tab connects: "direct" (with logins), "private" (nothing kept), "proxy", "vpn" (the connected VPN), or "tor" (.onion; asks approval). Default: the workspace\'s setting, else direct. Background runs can only connect directly, so where that setting is proxy, vpn or tor they need route "direct", which the user must have agreed to. Page text still reaches the model provider.'
			),
		back: z.boolean().optional().describe('navigate: go back in history instead of to a url.'),
		forward: z.boolean().optional().describe('navigate: go forward in history.'),
		reload: z.boolean().optional().describe('navigate: reload the page.'),
		fullPage: z.boolean().optional().describe('screenshot: capture the full scrollable page.'),
		directory: z.string().optional().describe(
			'screenshot/pdf/archive: save directory; only when the user asks for one.'
		),
		limit: z.number().int().min(1).optional().describe('console: max messages to return.'),
		maxChars: z.number().int().min(100).optional().describe('snapshot: max page text characters.'),
		kind: z.enum(ACT_KINDS).optional().describe('act: interaction kind.'),
		ref: z.string().optional().describe('act/screenshot: element ref from snapshot (e.g. "e12"). act scroll: scroll it into view.'),
		direction: z.enum(['up', 'down', 'left', 'right']).optional().describe('act scroll: direction without a ref. Default down.'),
		amount: z.number().min(0.1).max(20).optional().describe('act scroll: screens to scroll. Default 1.'),
		text: z.string().optional().describe('act type: text to enter.'),
		submit: z.boolean().optional().describe('act type: press Enter after typing.'),
		doubleClick: z.boolean().optional().describe('act click: double-click.'),
		button: z.enum(['left', 'right', 'middle']).optional().describe('act click: mouse button.'),
		key: z.string().optional().describe('act press: key name, e.g. "Enter", "Tab", "ArrowDown".'),
		values: z.array(z.string()).optional().describe('act select: option values to select.'),
		fields: z
			.array(z.object({ ref: z.string(), value: z.string() }))
			.optional()
			.describe('act fill: multiple {ref, value} pairs.'),
		startRef: z.string().optional().describe('act drag: source element ref.'),
		endRef: z.string().optional().describe('act drag: destination element ref.'),
		fn: z.string().optional().describe('act evaluate: JavaScript to run in the page.'),
		timeMs: z.number().int().min(0).optional().describe('act wait: milliseconds to wait.'),
		selector: z.string().optional().describe('act wait: CSS selector to wait for.'),
		loadState: z
			.enum(['load', 'domcontentloaded', 'networkidle'])
			.optional()
			.describe('act wait: page load state to wait for.'),
		timeoutMs: z.number().int().min(1).optional().describe('act: per-action timeout override.'),
		username: z
			.string()
			.optional()
			.describe('sign_in: which saved login to use when the site has several. Default: the first.'),
	}),
	capability: needed,
	access: ({ action, directory }) =>
		action === 'snapshot' || action === 'screenshot' || action === 'pdf' || action === 'archive' ? mediaAccess(directory) : {},
	execute: async (params, signal) => {
		signal?.throwIfAborted();
		if (!browserSessions.getStore()) return observe(() => bail((watch) => run(params, signal, watch), signal));
		if (params.route && params.route !== 'direct')
			throw new Error('Private, Tor and proxy tabs are only available in the browser pane, not in background runs.');
		const route = workspaceRoute(currentWorkspace().id);
		if (
			!params.route &&
			(params.action === 'open' || params.action === 'start') &&
			(route === 'tor' || route === 'proxy' || route === 'vpn')
		)
			throw new Error(
				`This workspace opens pages over its ${route === 'tor' ? 'Tor' : route === 'vpn' ? 'VPN' : 'proxy'} connection, which only the browser pane in the app does. Tell the user, and open it with route "direct" only after they agreed to that.`
			);
		const session = browserSession();
		if (session.closed) throw new Error('Browser run has ended.');
		switch (params.action) {
			case 'sign_in':
				throw new Error('Saved logins are filled in the browser pane only, not in background runs.');
			case 'status':
				return JSON.stringify({ running: session.context !== null, tabs: await tabList(signal) });
			case 'start': {
				await ensureStarted(signal);
				return JSON.stringify({ running: true, tabs: await tabList(signal) });
			}
			case 'stop': {
				if (session.context) await session.context.close();
				return JSON.stringify({ running: false });
			}
			case 'tabs':
				return JSON.stringify({ tabs: await tabList(signal) });
			case 'open': {
				if (!params.url) throw new Error('open requires a url.');
				const url = await assertHttpUrl(params.url);
				const ctx = await ensureStarted(signal);
				const page = await ctx.newPage();
				const owner = executionScope.getStore()?.ownerId;
				if (owner) pageOwners.set(page, owner);
				const targetId = [...session.pages.entries()].find(([, p]) => p === page)?.[0] ?? trackPage(page);
				try {
					await runBrowserPageOperation(page, signal, () =>
						page.goto(url, { waitUntil: 'domcontentloaded' })
					);
				} catch (error) {
					await page.close().catch(() => undefined);
					throw error;
				}
				return JSON.stringify({ targetId, url: page.url(), title: await page.title() });
			}
			case 'focus': {
				const { id, page } = getPage(params.targetId);
				await runBrowserPageOperation(page, signal, () => page.bringToFront());
				return JSON.stringify({ targetId: id, url: page.url() });
			}
			case 'close': {
				const { id, page } = getPage(params.targetId);
				await page.close();
				return JSON.stringify({ closed: id, tabs: await tabList(signal) });
			}
			case 'navigate': {
				const { id, page } = getPage(params.targetId);
				await runBrowserPageOperation(page, signal, async () => {
					if (params.back) await page.goBack({ waitUntil: 'domcontentloaded' });
					else if (params.forward) await page.goForward({ waitUntil: 'domcontentloaded' });
					else if (params.reload) await page.reload({ waitUntil: 'domcontentloaded' });
					else if (params.url)
						await page.goto(await assertHttpUrl(params.url), { waitUntil: 'domcontentloaded' });
					else throw new Error('navigate requires url, back, forward, or reload.');
				});
				return JSON.stringify({ targetId: id, url: page.url(), title: await page.title() });
			}
			case 'snapshot': {
				const { id, page } = getPage(params.targetId);
				const snapshot = (await runBrowserPageOperation(page, signal, () =>
					page.evaluate(SNAPSHOT_SCRIPT)
				)) as {
					title: string;
					text: string;
					elements: unknown[];
					elementsTruncated?: string;
				};
				const maxText = params.maxChars ?? SNAPSHOT_MAX_TEXT;
				return JSON.stringify({
					targetId: id,
					url: page.url(),
					title: snapshot.title,
					text: snapshot.text.slice(0, maxText),
					textTruncated: snapshot.text.length > maxText,
					elements: snapshot.elements,
					elementsTruncated: snapshot.elementsTruncated,
				});
			}
			case 'screenshot': {
				const { id, page } = getPage(params.targetId);
				const data = await runBrowserPageOperation(page, signal, () =>
					params.ref
						? page.locator(refSelector(params.ref)).screenshot()
						: page.screenshot({ fullPage: params.fullPage })
				);
				return saveFrom(
					id,
					page,
					params.ref ? 'screenshot-element' : params.fullPage ? 'screenshot-full' : 'screenshot',
					data.toString('base64'),
					params.directory,
					signal
				);
			}
			case 'pdf': {
				const { id, page } = getPage(params.targetId);
				const data = await runBrowserPageOperation(page, signal, () => page.pdf());
				return saveFrom(id, page, 'pdf', data.toString('base64'), params.directory, signal);
			}
			case 'archive': {
				const { id, page } = getPage(params.targetId);
				const { data } = await runBrowserPageOperation(page, signal, async () => {
					const cdp = await page.context().newCDPSession(page);
					try {
						return await cdp.send('Page.captureSnapshot', { format: 'mhtml' });
					} finally {
						await cdp.detach().catch(() => undefined);
					}
				});
				return saveFrom(id, page, 'archive', Buffer.from(data).toString('base64'), params.directory, signal);
			}
			case 'console': {
				const { id } = getPage(params.targetId);
				const logs = session.consoleLogs.get(id) ?? [];
				return JSON.stringify({ targetId: id, messages: logs.slice(-(params.limit ?? 50)) });
			}
			case 'act': {
				if (!params.kind) throw new Error('act requires a kind (click, type, press, ...).');
				const result = await runAct({ ...params, kind: params.kind }, signal);
				return JSON.stringify({ result });
			}
		}
	},
});
