import { secure } from '../../../../browser/passwords';
import type { BrowserTab, FrameWorld } from './pane';

const AUTO_ATTACH = { autoAttach: true, waitForDebuggerOnStart: false, flatten: true };

interface Frame {
	id: string;
	url: string;
	loaderId: string;
}

interface Tree {
	frame: Frame;
	childFrames?: Tree[];
}

const flatten = (tree: Tree): Frame[] => [tree.frame, ...(tree.childFrames ?? []).flatMap(flatten)];

// A frame from another site runs in its own process and is reached through its own debugger
// session; the tab keeps one per such frame, nested ones included.
export function attachFrames(tab: BrowserTab): void {
	const contents = tab.view.webContents;
	const sessions = (tab.frameSessions = new Set());
	contents.debugger.on('message', (_event, method, params) => {
		if (method.startsWith('Page.')) tab.frameList = undefined;
		else if (method === 'Target.attachedToTarget') {
			const { sessionId, targetInfo } = params as { sessionId: string; targetInfo: { type: string } };
			if (targetInfo.type !== 'iframe') return;
			sessions.add(sessionId);
			tab.frameList = undefined;
			void contents.debugger.sendCommand('Target.setAutoAttach', AUTO_ATTACH, sessionId).catch(() => undefined);
			void contents.debugger.sendCommand('Page.enable', {}, sessionId).catch(() => undefined);
		} else if (method === 'Target.detachedFromTarget') {
			sessions.delete((params as { sessionId: string }).sessionId);
			tab.frameList = undefined;
		}
	});
	void contents.debugger.sendCommand('Target.setAutoAttach', AUTO_ATTACH).catch(() => undefined);
	void contents.debugger.sendCommand('Page.enable').catch(() => undefined);
}

// The tab's secure frames below the top page, each with a private script world the page cannot
// reach. A world belongs to one document: when the frame navigates it gets a new one. The frame
// trees are walked again only after a page event or a frame session coming or going.
export async function frameWorlds(tab: BrowserTab): Promise<FrameWorld[]> {
	const contents = tab.view.webContents;
	if (!secure(contents.getURL())) return [];
	if (tab.frameList) return tab.frameList;
	const live: FrameWorld[] = (tab.frameList = []);
	const found = new Map<string, { frame: Frame; session?: string }>();
	for (const session of [undefined, ...(tab.frameSessions ?? [])]) {
		const tree = (await contents.debugger.sendCommand('Page.getFrameTree', {}, session).catch(() => null)) as {
			frameTree: Tree;
		} | null;
		if (!tree) {
			if (session) tab.frameSessions?.delete(session);
			else tab.frameList = undefined;
			continue;
		}
		const frames = flatten(tree.frameTree);
		// The top page has its own world; a frame from another site is listed by its own session.
		for (const frame of session ? frames : frames.slice(1))
			if (session || !found.has(frame.id)) found.set(frame.id, { frame, session });
	}
	const worlds = (tab.frameWorlds ??= new Map());
	for (const { frame, session } of found.values()) {
		if (!secure(frame.url)) continue;
		const key = `${frame.id}:${frame.loaderId}`;
		let world = worlds.get(key);
		if (!world) {
			const created = (await contents.debugger
				.sendCommand('Page.createIsolatedWorld', { frameId: frame.id, worldName: 'kucedr-autofill' }, session)
				.catch(() => null)) as { executionContextId: number } | null;
			if (!created) {
				tab.frameList = undefined;
				continue;
			}
			world = { key, url: frame.url, session, context: created.executionContextId };
			worlds.set(key, world);
		}
		live.push(world);
	}
	for (const key of worlds.keys()) if (!live.some((world) => world.key === key)) worlds.delete(key);
	return live;
}

export async function evaluate(tab: BrowserTab, world: FrameWorld, expression: string, userGesture = false): Promise<unknown> {
	const { result, exceptionDetails } = (await tab.view.webContents.debugger.sendCommand(
		'Runtime.evaluate',
		{ expression, contextId: world.context, returnByValue: true, userGesture },
		world.session
	)) as { result: { value?: unknown }; exceptionDetails?: { text: string } };
	if (exceptionDetails) throw new Error(exceptionDetails.text);
	return result.value;
}
