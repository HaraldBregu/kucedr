import { createHash, randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-download-test-'));
process.env.KUCEDR_E2E_DATA_ROOT = path.join(root, 'data');
const mockPlaces: Record<string, string> = { temp: path.join(root, 'temp'), downloads: path.join(root, 'downloads') };
const mockShow = jest.fn();

jest.mock('electron', () => {
	const { electron } = jest.requireActual<typeof import('../../browser/pane')>('../../browser/pane');
	return {
		...electron,
		app: { ...(electron as unknown as { app: object }).app, getPath: (name: string) => mockPlaces[name] ?? mockPlaces.temp },
		shell: { showItemInFolder: mockShow },
	};
});

jest.mock('../../../../../src/main/browser/tor', () => ({ findTor: async () => '127.0.0.1:9050' }));
jest.mock('../../../../../src/main/agent/knowledge/rag/rag_schedule', () => ({ rescheduleRagIndexing: jest.fn(), unscheduleRagIndexing: jest.fn() }));

import type { BrowserRoute } from '../../../../../src/shared/browser';
import { closeTab } from '../../../../../src/main/agent/tools/web/browser/close';
import { createTab } from '../../../../../src/main/agent/tools/web/browser/create';
import { holdDownload } from '../../../../../src/main/agent/tools/web/browser/hold';
import { paneDownloads, paneTabs, type BrowserTab } from '../../../../../src/main/agent/tools/web/browser/pane';
import { answerDownload } from '../../../../../src/main/agent/tools/web/browser/release';
import { tabs } from '../../../../../src/main/agent/tools/web/browser/tabs';
import { removeWorkspace } from '../../../../../src/main/workspaces/remove';
import { setSealed } from '../../../../../src/main/workspaces/seal';
import { withinWorkspace } from '../../../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../../../src/main/workspaces/write';
import { flush, sessions, type Contents } from '../../browser/pane';

class Item extends EventEmitter {
	file = '';
	paused = false;
	resumed = 0;
	cancelled = 0;
	resumable = true;
	constructor(readonly url: string, readonly name: string) {
		super();
	}
	getURL = (): string => this.url;
	getURLChain = (): string[] => [this.url];
	getFilename = (): string => this.name;
	setSavePath = (file: string): void => void (this.file = file);
	pause = (): void => void (this.paused = true);
	canResume = (): boolean => this.resumable;
	getTotalBytes = (): number => 10;
	getReceivedBytes = (): number => 4;
	resume = (): void => {
		this.paused = false;
		this.resumed += 1;
	};
	cancel = (): void => {
		this.cancelled += 1;
		this.emit('done', {}, 'cancelled');
	};
	arrive(text: string): void {
		fs.writeFileSync(this.file, text);
		this.emit('done', {}, 'completed');
	}
}

const contents = (tab: BrowserTab): Contents => tab.view.webContents as unknown as Contents;
const downloads = (): string[] => fs.readdirSync(mockPlaces.downloads).sort();
const held = (): string[] => fs.readdirSync(mockPlaces.temp);
const event = () => ({ preventDefault: jest.fn() });

function open(url = 'https://a.example/', route: BrowserRoute = 'direct'): BrowserTab {
	const tab = createTab('chat', undefined, route);
	contents(tab).navigate(url);
	return tab;
}

function start(tab: BrowserTab, name = 'report.pdf', url = `https://files.example/${name}`, route: BrowserRoute = 'direct') {
	const item = new Item(url, name);
	const started = event();
	holdDownload(started as never, item as never, tab.view.webContents, route);
	return { item, stopped: started.preventDefault, download: paneDownloads.find((entry) => (entry.item as unknown) === item)! };
}

async function hashed(download: { sha256?: string }): Promise<void> {
	while (!download.sha256) await flush();
}

beforeAll(() => jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] }));
beforeEach(() => {
	for (const folder of Object.values(mockPlaces)) {
		fs.rmSync(folder, { recursive: true, force: true });
		fs.mkdirSync(folder, { recursive: true });
	}
	for (const tab of paneTabs.values()) closeTab(tab);
	paneDownloads.length = 0;
});
afterAll(() => {
	jest.useRealTimers();
	fs.rmSync(root, { recursive: true, force: true });
});

describe('a download', () => {
	it('waits outside Downloads until the user agrees', async () => {
		const { item, download } = start(open());
		expect(item.paused).toBe(true);
		expect(path.dirname(path.dirname(item.file))).toBe(mockPlaces.temp);
		expect(tabs().downloads).toEqual([expect.objectContaining({ file: 'report.pdf', site: 'files.example', state: 'asking' })]);
		expect(tabs().downloads[0]).not.toHaveProperty('path');
		answerDownload(download, 'save');
		expect(item.resumed).toBe(1);
		expect(tabs().downloads[0]).toMatchObject({ state: 'saving', progress: 0.4 });
		expect(downloads()).toEqual([]);
		item.arrive('content');
		expect(downloads()).toEqual(['report.pdf']);
		expect(fs.readFileSync(path.join(mockPlaces.downloads, 'report.pdf'), 'utf8')).toBe('content');
		expect(held()).toEqual([]);
		answerDownload(download, 'save');
		expect([item.resumed, tabs().downloads[0].state]).toEqual([1, 'done']);
		answerDownload(download, 'show');
		expect(mockShow).toHaveBeenCalledWith(path.join(mockPlaces.downloads, 'report.pdf'));
	});

	it('that arrives before the answer still waits, and its content can be checked', async () => {
		const { item, download } = start(open());
		item.arrive('content');
		await hashed(download);
		expect(download.sha256).toBe(createHash('sha256').update('content').digest('hex'));
		expect(downloads()).toEqual([]);
		answerDownload(download, 'save');
		expect(item.resumed).toBe(0);
		expect(downloads()).toEqual(['report.pdf']);
	});

	it('never writes over a file that is there', () => {
		fs.writeFileSync(path.join(mockPlaces.downloads, 'report.pdf'), 'mine');
		fs.writeFileSync(path.join(mockPlaces.downloads, 'report (1).pdf'), 'mine too');
		const { item, download } = start(open());
		answerDownload(download, 'save');
		item.arrive('new');
		expect(downloads()).toEqual(['report (1).pdf', 'report (2).pdf', 'report.pdf']);
		expect(fs.readFileSync(path.join(mockPlaces.downloads, 'report.pdf'), 'utf8')).toBe('mine');
		expect(download.file).toBe('report (2).pdf');
	});

	it.each(['../../escape.sh', '/etc/escape.sh'])('named %s stays in its folder', (name) => {
		const { item, download } = start(open(), name);
		expect(path.dirname(path.dirname(item.file))).toBe(mockPlaces.temp);
		answerDownload(download, 'save');
		item.arrive('x');
		expect(downloads()).toEqual(['escape.sh']);
	});

	it('leaves nothing behind when refused, before or after it arrived', () => {
		const tab = open();
		const first = start(tab, 'one.zip');
		fs.writeFileSync(first.item.file, 'part');
		answerDownload(first.download, 'cancel');
		const second = start(tab, 'two.zip');
		second.item.arrive('whole');
		answerDownload(second.download, 'cancel');
		expect([held(), downloads(), paneDownloads]).toEqual([[], [], []]);
	});

	it('is cancelled when its tab closes unanswered, but goes on when the user agreed', () => {
		const tab = open();
		const asking = start(tab, 'one.zip');
		const agreed = start(tab, 'two.zip');
		answerDownload(agreed.download, 'save');
		closeTab(tab);
		expect([asking.item.cancelled, agreed.item.cancelled]).toEqual([1, 0]);
		agreed.item.arrive('x');
		expect(downloads()).toEqual(['two.zip']);
	});

	it('that breaks off can be tried again, or let go', () => {
		const { item, download } = start(open());
		answerDownload(download, 'save');
		item.emit('updated', {}, 'interrupted');
		expect(download).toMatchObject({ state: 'failed', retry: true });
		answerDownload(download, 'save');
		expect(item.resumed).toBe(2);
		item.emit('updated', {}, 'interrupted');
		answerDownload(download, 'dismiss');
		expect(item.cancelled).toBe(1);
		expect(paneDownloads).toEqual([]);
	});

	it('is refused in a Tor tab', () => {
		const tab = open('https://a.example/', 'tor');
		const { stopped, download } = start(tab, 'x.pdf', 'https://files.example/x.pdf', 'tor');
		expect(stopped).toHaveBeenCalled();
		expect(download).toBeUndefined();
		expect(tab.blocked).toEqual([{ url: 'https://files.example/x.pdf', reason: 'download' }]);
		expect(held()).toEqual([]);
	});

	it('is refused once five from the same tab or site wait', () => {
		const tab = open();
		for (let at = 0; at < 5; at += 1) expect(start(tab, `${at}.zip`).stopped).not.toHaveBeenCalled();
		expect(start(tab, 'six.zip', 'https://other.example/six.zip').stopped).toHaveBeenCalled();
		const other = open('https://b.example/');
		expect(start(other, 'six.zip').stopped).toHaveBeenCalled();
		expect(start(other, 'six.zip', 'https://other.example/six.zip').stopped).not.toHaveBeenCalled();
		expect(paneDownloads).toHaveLength(6);
	});

	it('the user picked from the menu of the page starts without asking, and only that one', () => {
		const tab = open();
		tab.wanted = 'https://files.example/picture.png';
		const { item, download } = start(tab, 'picture.png');
		expect(download.state).toBe('saving');
		expect(item.resumed).toBe(1);
		expect(start(tab, 'picture.png').download.state).toBe('asking');
	});

	it('of a page with no tab is refused', () => {
		const stopped = event();
		holdDownload(stopped as never, new Item('https://a.example/x', 'x') as never, {} as never, 'direct');
		expect(stopped.preventDefault).toHaveBeenCalled();
	});

	it('in an empty tab a page opened for it belongs to that page, and the empty tab goes', async () => {
		const tab = open();
		const empty = createTab('chat');
		empty.source = tab.id;
		const { download } = start(empty);
		expect(download.targetId).toBe(tab.id);
		await flush();
		expect(paneTabs.has(empty.id)).toBe(false);
		expect(download.state).toBe('asking');
	});

	it('of a private tab goes on after the tab is closed, and only then is what the tab kept wiped', async () => {
		const tab = open('https://a.example/', 'private');
		const { item, download } = start(tab, 'x.pdf', 'https://files.example/x.pdf', 'private');
		answerDownload(download, 'save');
		closeTab(tab);
		await flush();
		const { clearData } = sessions.get(tab.partition)!;
		expect(clearData).not.toHaveBeenCalled();
		expect(tabs().downloads).toMatchObject([{ state: 'saving' }]);

		item.arrive('x');
		await flush();
		expect(downloads()).toEqual(['x.pdf']);
		expect(clearData).toHaveBeenCalledTimes(1);
		expect(tabs().downloads).toEqual([]);
	});

	it('of a private tab is no longer listed once the tab is closed', () => {
		const tab = open('https://a.example/', 'private');
		const { item, download } = start(tab, 'x.pdf', 'https://files.example/x.pdf', 'private');
		answerDownload(download, 'save');
		item.arrive('x');
		expect(tabs().downloads).toHaveLength(1);
		closeTab(tab);
		expect(tabs().downloads).toEqual([]);
	});
});

describe('the workspace of open tabs and downloads', () => {
	let id: string;
	beforeEach(() => {
		id = randomUUID();
		const folder = path.join(root, id);
		fs.mkdirSync(folder, { recursive: true });
		writeWorkspaces([{ id, name: 'Case', folder }]);
	});

	it('is the case once it is sealed, and no case once it is not', () => {
		const other = open();
		const [tab, download] = withinWorkspace(id, () => {
			const opened = open();
			return [opened, start(opened).download] as const;
		});
		setSealed(id, true);
		const place = path.join(root, 'data', 'sealed', id);
		expect([tab.workspace.case, download.workspace.case, other.workspace.case]).toEqual([place, place, undefined]);
		expect(tab.workspace.library).toBe(path.join(place, 'library'));
		setSealed(id, false);
		expect([tab.workspace.case, download.workspace.case]).toEqual([undefined, undefined]);
	});

	it('ends every download that still runs or could be tried again when it is deleted, and none of another one', async () => {
		const [running, broken] = withinWorkspace(id, () => {
			const tab = open('https://b.example/');
			return [start(tab, 'one.zip'), start(tab, 'two.zip')];
		});
		const other = start(open(), 'three.zip');
		for (const { download } of [running, broken, other]) answerDownload(download, 'save');
		broken.item.emit('updated', {}, 'interrupted');
		await removeWorkspace(id);
		expect([running.item.cancelled, broken.item.cancelled, other.item.cancelled]).toEqual([1, 1, 0]);
		expect(paneDownloads).toEqual([other.download]);
	});
});
