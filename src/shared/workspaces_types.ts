export const DEFAULT_WORKSPACE = 'default';
export const DEFAULT_WORKSPACE_NAME = 'Personal';
export const WORKSPACE_PRESETS = 10;
export const WORKSPACE_NAME_MAX = 64;
export const WORKSPACE_EXCLUDED_MAX = 100;
export const WORKSPACE_SHAPES = ['circle', 'rounded', 'square', 'hexagon', 'none'] as const;
export type WorkspaceShape = (typeof WORKSPACE_SHAPES)[number];

export interface WorkspaceRecord {
	id: string;
	name: string;
	folder: string;
	image?: string;
	preset?: number;
	// The avatar's outline; none hides the avatar. A circle when left out.
	shape?: WorkspaceShape;
	// A sealed case keeps its own memory, knowledge and Library, apart from every other workspace.
	sealed?: boolean;
	// Folders inside the workspace folder that are no part of the workspace, relative to it with `/` between names:
	// Files does not show them and no agent reads or changes them.
	excluded?: string[];
}

export interface WorkspaceInfo {
	id: string;
	name: string;
	folder: string;
	image?: string;
	preset?: number;
	// The avatar's outline; none hides the avatar. A circle when left out.
	shape?: WorkspaceShape;
	missing: boolean;
	/** The connection new browser tabs in this workspace take unless one is chosen. */
	route: import('./browser').BrowserRoute;
	sealed?: boolean;
	excluded?: string[];
	running?: number;
	waiting?: number;
}

export interface WorkspaceContents {
	chats: { id: string; title: string; archived: boolean }[];
	tasks: string[];
	bots: string[];
	browser: boolean;
	case: boolean;
}

export interface LeftIndex {
	readonly index: string;
	readonly namespace: string;
}

export interface WorkspacesState {
	current: string;
	workspaces: WorkspaceInfo[];
}

export interface WorkspacesApi {
	list(): Promise<WorkspacesState>;
	select(id: string): Promise<void>;
	// A new workspace starts with a folder the user picks; the app keeps the pick, so the window never names the folder.
	pick(): Promise<string | null>;
	// Folders to leave out, picked inside the folder of the workspace, or of the last pick when no workspace is given.
	pickExcluded(id?: string): Promise<string[]>;
	create(excluded: string[]): Promise<WorkspaceInfo>;
	setExcluded(id: string, excluded: string[]): Promise<void>;
	rename(id: string, name: string): Promise<void>;
	locate(id: string): Promise<boolean>;
	openWindow(id: string): Promise<void>;
	pickImage(id: string): Promise<boolean>;
	removeImage(id: string): Promise<void>;
	setPreset(id: string, preset: number): Promise<void>;
	setShape(id: string, shape: WorkspaceShape): Promise<void>;
	setRoute(id: string, route: import('./browser').BrowserRoute): Promise<void>;
	setSealed(id: string, sealed: boolean): Promise<void>;
	// A sealed case's captures and log; open a capture, export the evidence bundle, check a bundle.
	caseInfo(id: string): Promise<import('./case').CaseInfo>;
	caseOpen(id: string, file: string): Promise<void>;
	caseExport(id: string): Promise<string | null>;
	caseCheck(): Promise<import('./case').BundleCheck | null>;
	// The RFC 3161 service this case chose, and a timestamp of its log's latest entry.
	caseTimestampService(id: string): Promise<string>;
	caseTimestampServiceSet(id: string, url: string): Promise<void>;
	caseTimestamp(id: string): Promise<{ file: string; digest: string }>;
	contents(id: string): Promise<WorkspaceContents>;
	reveal(id: string): Promise<void>;
	remove(id: string, deleteChats: boolean): Promise<LeftIndex | null>;
	onChanged(callback: () => void): () => void;
}
