import type {
	BrowserAddress,
	BrowserAddressValues,
	BrowserImportPick,
	BrowserImportRequest,
	BrowserImportSummary,
	BrowserLogin,
	BrowserLoginChange,
	BrowserPasswordStatus,
	BrowserLibraryCounts,
	BrowserPlace,
	BrowserSource,
	BrowserVisit,
} from './browser_import';
import type { VpnStatus } from './vpn';

// How a tab connects: the shared profile with logins, a disposable private profile, or a
// disposable profile sent through Tor or the user's proxy.
export const BROWSER_ROUTES = ['direct', 'private', 'tor', 'proxy', 'vpn'] as const;
export type BrowserRoute = (typeof BROWSER_ROUTES)[number];

export interface BrowserBlocked {
	readonly url: string;
	readonly reason: 'local' | 'secret' | 'route' | 'download' | 'onion' | 'tracker' | 'dangerous' | 'popup';
}

export interface BrowserDownload {
	readonly file: string;
	readonly site: string;
	readonly state: 'asking' | 'saving' | 'done' | 'failed';
	// The SHA-256 of the file, once it has arrived, so it can be checked before it is opened.
	readonly sha256?: string;
}

// What a site may ask for in the pane; every other request is denied without asking.
export type BrowserSitePermission = 'camera' | 'microphone';

export interface BrowserPermissionRequest {
	readonly site: string;
	readonly kinds: readonly BrowserSitePermission[];
}

export interface BrowserConnections {
	// host:port of a Tor SOCKS port; empty finds Tor Browser or the Tor service.
	readonly tor: string;
	// scheme://host:port of the user's proxy; empty when none.
	readonly proxy: string;
}

export interface BrowserPaneTab {
	readonly targetId: string;
	readonly chat: string;
	readonly url: string;
	readonly title: string;
	readonly loading: boolean;
	readonly order: number;
	readonly back: boolean;
	readonly forward: boolean;
	readonly route: BrowserRoute;
	readonly error?: string;
	readonly icon?: string;
	// A manual sign-in waiting for "Save password?"; never carries the password.
	readonly offer?: { readonly username: string; readonly site: string; readonly update: boolean };
	readonly blocked?: readonly BrowserBlocked[];
	readonly trackers?: number;
	readonly danger?: string;
	readonly download?: BrowserDownload;
	readonly permission?: BrowserPermissionRequest;
	readonly handoff?: 'signin' | 'refused';
}

export interface BrowserPaneState {
	readonly tabs: readonly BrowserPaneTab[];
	readonly acting: readonly string[];
}

export interface BrowserPaneCommand {
	readonly targetId?: string;
	readonly command: 'back' | 'forward' | 'reload' | 'stop' | 'navigate' | 'focus' | 'close' | 'new' | 'move' | 'handoff' | 'dismiss';
	readonly url?: string;
	readonly chat?: string;
	readonly index?: number;
	readonly route?: BrowserRoute;
}

export interface BrowserPaneView {
	readonly targetId: string;
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
}

export interface BrowserPaneApi {
	state(): Promise<BrowserPaneState>;
	command(request: BrowserPaneCommand): Promise<void>;
	view(request: BrowserPaneView | null): void;
	onChanged(callback: (state: BrowserPaneState) => void): () => void;
	// The autofill list's "Manage passwords" row was chosen in a tab this window shows.
	onManagePasswords(callback: () => void): () => void;
	// A login was picked, or a sign-in saved, while the saved passwords were locked.
	onPasswordsLocked(callback: (targetId: string) => void): () => void;
	// The primary password, or null to use Touch ID.
	passwordsUnlock(password: string | null): Promise<void>;
	passwordsLock(): Promise<void>;
	passwordsPrimarySet(current: string, next: string | null, touch: boolean): Promise<void>;
	sources(): Promise<BrowserSource[]>;
	importData(request: BrowserImportRequest): Promise<BrowserImportSummary>;
	importPicked(request: BrowserImportPick): Promise<BrowserImportSummary | null>;
	suggest(text: string): Promise<BrowserPlace[]>;
	bookmarks(): Promise<BrowserPlace[]>;
	bookmarksAdd(place: BrowserPlace): Promise<void>;
	bookmarksUpdate(url: string, place: BrowserPlace): Promise<void>;
	bookmarksDelete(urls: string[]): Promise<void>;
	bookmarksMove(urls: string[], folder: string): Promise<void>;
	bookmarksRestore(): Promise<void>;
	bookmarkFolders(): Promise<string[]>;
	folderAdd(parent: string, name: string): Promise<string>;
	folderRename(path: string, name: string): Promise<void>;
	folderDelete(path: string): Promise<void>;
	bookmarksClear(): Promise<boolean>;
	bookmarksExport(): Promise<boolean>;
	library(): Promise<BrowserLibraryCounts>;
	history(): Promise<BrowserVisit[]>;
	historyDelete(url: string): Promise<void>;
	historyClear(): Promise<boolean>;
	passwordsStatus(): Promise<BrowserPasswordStatus>;
	passwordsImport(): Promise<number | null>;
	passwordsList(): Promise<BrowserLogin[]>;
	passwordsClear(): Promise<boolean>;
	passwordsUpdate(id: string, change: BrowserLoginChange): Promise<void>;
	passwordsDelete(id: string): Promise<boolean>;
	passwordsOffer(targetId: string, answer: 'save' | 'never' | 'dismiss'): Promise<void>;
	passwordsNever(): Promise<string[]>;
	passwordsNeverRemove(site: string): Promise<void>;
	passwordsMatch(targetId: string): Promise<BrowserLogin[]>;
	passwordsFill(targetId: string, id: string): Promise<void>;
	passwordsAdd(change: BrowserLoginChange): Promise<void>;
	passwordsRestore(): Promise<void>;
	passwordsReveal(id: string, passphrase?: string): Promise<string>;
	passwordsCopy(id: string, passphrase?: string): Promise<void>;
	passwordsExport(passphrase?: string): Promise<boolean>;
	addressesList(): Promise<BrowserAddress[]>;
	addressesSave(id: string | null, values: BrowserAddressValues): Promise<void>;
	addressesDelete(id: string): Promise<boolean>;
	downloadAnswer(targetId: string, answer: 'save' | 'cancel' | 'dismiss' | 'show'): Promise<void>;
	permissionAnswer(targetId: string, answer: 'allow' | 'block' | 'dismiss'): Promise<void>;
	dangerContinue(targetId: string): Promise<void>;
	connections(): Promise<BrowserConnections>;
	connectionsSet(connections: BrowserConnections): Promise<void>;
	// The Tor address that answers now, or null.
	torFind(): Promise<string | null>;
	vpn(): Promise<VpnStatus>;
	vpnLocations(): Promise<{ id: string; name: string }[]>;
	vpnConnect(locationId: string): Promise<void>;
	vpnDisconnect(): Promise<void>;
	onVpnChanged(callback: (status: VpnStatus) => void): () => void;
	cursor(): Promise<boolean>;
	cursorSet(enabled: boolean): Promise<void>;
	reopenTabs(): Promise<boolean>;
	// The Chrome profile the agent browser used before the pane, if it is still on disk.
	agentProfile(): Promise<boolean>;
	agentProfileCarry(): Promise<{ logins: number; signIns: number }>;
	agentProfileDelete(): Promise<boolean>;
	reopenTabsSet(enabled: boolean): Promise<void>;
}
