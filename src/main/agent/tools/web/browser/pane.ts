import { EventEmitter } from 'node:events';
import type { BrowserWindow, DownloadItem, Rectangle, WebContents, WebContentsView } from 'electron';
import type { Workspace } from '../../../../workspaces/types';
import type {
	BrowserBlocked,
	BrowserDownload,
	BrowserPermissionRequest,
	BrowserRoute,
} from '../../../../../shared/browser';

export interface BrowserTab {
	readonly id: string;
	readonly view: WebContentsView;
	readonly logs: string[];
	readonly route: BrowserRoute;
	readonly partition: string;
	// Settles when the tab's connection is in place; rejects when Tor or the proxy is unavailable.
	readonly ready: Promise<void>;
	readonly blocked: BrowserBlocked[];
	trackers: number;
	danger?: string;
	passed?: Set<string>;
	// A site permission request waiting for the user's answer in the pane.
	permission?: BrowserPermissionRequest & { readonly origin: string; readonly answer: (allowed: boolean) => void };
	// What the user allowed on this page, as `origin kind`; cleared when the tab navigates.
	granted?: Set<string>;
	chat?: string;
	owner?: string;
	agent?: boolean;
	order: number;
	position: number;
	pinned?: boolean;
	source?: string;
	keyboard?: boolean;
	searched?: string;
	found?: { active: number; matches: number };
	login?: { id: number; origin: string; answer: (username?: string, password?: string) => void };
	full?: Rectangle;
	wanted?: string;
	error?: string;
	refused?: boolean;
	touched?: number;
	// When it was last shown or used by the agent; a resting tab is treated like a background tab.
	used: number;
	resting: boolean;
	popup?: BrowserWindow;
	opener?: string;
	readonly guest?: boolean;
	family?: Set<string>;
	icon?: string;
	pointer?: { x: number; y: number };
	filled?: boolean;
	scripted?: boolean;
	host?: BrowserWindow;
	workspace: Workspace;
	// Encrypts what the page's private script world reports about a sign-in; known only to main
	// and that world.
	captureKey?: Buffer;
	// A sign-in waiting for the user's answer; the password stays in main memory only.
	offer?: { url: string; username: string; password: Buffer; update: boolean };
	pending?: { entries: { url: string; title: string }[]; index: number; scroll?: number };
	// How far down the page on screen is scrolled, as the autofill world last reported it.
	scroll?: { url: string; y: number };
	// Debugger sessions of frames from other sites, and the autofill world in each secure frame.
	frameSessions?: Set<string>;
	frameWorlds?: Map<string, FrameWorld>;
	// The secure frames' worlds as last listed; dropped when a frame or its session changes.
	frameList?: FrameWorld[];
	// A login picked while the saved passwords were locked, filled once they are opened. asked: a window asked for the primary
	// password; until one did, the next pane that shows the tab does.
	pendingFill?: { id: string; frame?: FrameWorld; asked: boolean };
}

export interface FrameWorld {
	readonly key: string;
	readonly url: string;
	readonly session?: string;
	readonly context: number;
}

// path is the holding file until the user agrees, then the file in Downloads; received is set
// when the bytes arrived before the answer.
export interface PaneDownload {
	readonly id: string;
	readonly targetId: string;
	readonly route: BrowserRoute;
	readonly partition: string;
	workspace: Workspace;
	readonly item: DownloadItem;
	readonly site: string;
	file: string;
	path: string;
	state: BrowserDownload['state'];
	received?: boolean;
	retry?: boolean;
	dismissed?: boolean;
	sha256?: string;
}

export const pane = { width: 1280, height: 800, order: 0, position: 0, next: 1 };
export const paneTabs = new Map<string, BrowserTab>();
export const paneDownloads: PaneDownload[] = [];
export const paneEvents = new EventEmitter();
export const acting = new Map<string, number>();
export const acted = new Map<string, number>();
// The tab each app window currently shows in its pane, keyed by that window's renderer.
export const paneShown = new Map<WebContents, BrowserTab>();
// The browser's own window of each workspace, while the browser is moved out of the chat.
export const paneWindows = new Map<string, BrowserWindow>();
