export const DEFAULT_WORKSPACE = 'default';
export const DEFAULT_WORKSPACE_NAME = 'Personal';
export const WORKSPACE_PRESETS = 10;

export interface WorkspaceRecord {
	id: string;
	name: string;
	folder: string;
	image?: string;
	preset?: number;
	// A sealed case keeps its own memory, knowledge and Library, apart from every other workspace.
	sealed?: boolean;
}

export interface WorkspaceInfo {
	id: string;
	name: string;
	folder: string;
	image?: string;
	preset?: number;
	missing: boolean;
	/** The connection new browser tabs in this workspace take unless one is chosen. */
	route: import('./browser').BrowserRoute;
	sealed?: boolean;
	specialist?: string;
	running?: number;
	waiting?: number;
}

export interface WorkspaceContents {
	chats: { id: string; title: string; archived: boolean }[];
	tasks: string[];
	browser: boolean;
}

export interface WorkspacesState {
	current: string;
	workspaces: WorkspaceInfo[];
}

export interface WorkspacesApi {
	list(): Promise<WorkspacesState>;
	select(id: string): Promise<void>;
	create(): Promise<WorkspaceInfo | null>;
	rename(id: string, name: string): Promise<void>;
	locate(id: string): Promise<boolean>;
	openWindow(id: string): Promise<void>;
	pickImage(id: string): Promise<boolean>;
	removeImage(id: string): Promise<void>;
	setPreset(id: string, preset: number): Promise<void>;
	setRoute(id: string, route: import('./browser').BrowserRoute): Promise<void>;
	setSealed(id: string, sealed: boolean): Promise<void>;
	specialists(id: string): Promise<import('./specialists').SpecialistsState>;
	setSpecialist(id: string, name: string | null, hash?: string): Promise<void>;
	exportSpecialist(name: string): Promise<boolean>;
	reviewSpecialist(): Promise<import('./specialists').SpecialistReview | null>;
	importSpecialist(hash: string, overwrite: boolean): Promise<string>;
	// A sealed case's captures and log; open a capture, export the evidence bundle, check a bundle.
	caseInfo(id: string): Promise<import('./case').CaseInfo>;
	caseOpen(id: string, file: string): Promise<void>;
	caseExport(id: string): Promise<string | null>;
	caseCheck(): Promise<import('./case').BundleCheck | null>;
	// The RFC 3161 service this case chose, and a timestamp of its log's latest entry.
	caseTimestampService(id: string): Promise<string>;
	caseTimestampServiceSet(id: string, url: string): Promise<void>;
	caseTimestamp(id: string): Promise<{ file: string; digest: string }>;
	// The screening service and link scanner this case uses with the firm's own keys.
	caseServices(id: string): Promise<import('./case').CaseServices>;
	caseServiceSet(id: string, kind: 'screening' | 'scanning', service: string, key: string): Promise<void>;
	contents(id: string): Promise<WorkspaceContents>;
	reveal(id: string): Promise<void>;
	remove(id: string, deleteChats: boolean): Promise<void>;
	onChanged(callback: () => void): () => void;
}
