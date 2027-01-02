export interface AppLogEntry {
	timestamp: string;
	level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
	source: string;
	message: string;
}

export interface ActivityDay {
	readonly date: string;
	readonly value: number;
}

export type MicrophoneSystemPermissionStatus =
	| 'not-determined'
	| 'granted'
	| 'denied'
	| 'restricted'
	| 'unknown'
	| 'unsupported';

export interface MicrophonePermissionSettings {
	readonly enabled: boolean;
	readonly systemStatus: MicrophoneSystemPermissionStatus;
	readonly canRequest: boolean;
}

export type CameraSystemPermissionStatus =
	| 'not-determined'
	| 'granted'
	| 'denied'
	| 'restricted'
	| 'unknown'
	| 'unsupported';

export interface CameraPermissionSettings {
	readonly enabled: boolean;
	readonly systemStatus: CameraSystemPermissionStatus;
	readonly canRequest: boolean;
}

export interface ScreenCapturePermissionSettings {
	readonly systemStatus: MicrophoneSystemPermissionStatus;
}

export type SystemPreferencePaneId =
	| 'ScreenCapture'
	| 'Camera'
	| 'Microphone'
	| 'Notifications'
	| 'FilesAndFolders'
	| 'LocalNetwork';

export const APP_LANGUAGES = ['en', 'it'] as const;

export type AppLanguage = (typeof APP_LANGUAGES)[number];

export const APP_LANGUAGE_NAMES: Record<AppLanguage, string> = { en: 'English', it: 'Italiano' };

export const READER_THEMES = ['system', 'white', 'warm', 'sepia', 'dark', 'black'] as const;

export const READER_FONTS = ['system', 'literata', 'source', 'inter', 'atkinson'] as const;

export const READER_HEADING_FONTS = ['body', 'inter', 'literata'] as const;

export interface WorkspaceReader {
	readonly theme: (typeof READER_THEMES)[number];
	readonly font: (typeof READER_FONTS)[number];
	readonly headingFont: (typeof READER_HEADING_FONTS)[number];
	readonly size: number;
}

export const CHAT_TEXT_SIZES = ['extra-small', 'small', 'medium', 'large', 'extra-large'] as const;

export type ChatTextSize = (typeof CHAT_TEXT_SIZES)[number];

export const APP_FONTS = ['inter', 'atkinson', 'system'] as const;

export type AppFont = (typeof APP_FONTS)[number];

export const ZOOM_FACTORS = [1, 1.1, 1.25, 1.5, 1.75, 2] as const;

export type ZoomFactor = (typeof ZOOM_FACTORS)[number];

export type AppTheme = 'light' | 'dark' | 'system';

export const UPDATE_CHANNELS = ['stable', 'beta', 'off'] as const;

export type UpdateChannel = (typeof UPDATE_CHANNELS)[number];

// What the app looks like before the user picks anything; main stores these and the renderer paints them first.
export const APP_SETTING_DEFAULTS: {
	readonly language: AppLanguage;
	readonly theme: AppTheme;
	readonly chatTextSize: ChatTextSize;
	readonly font: AppFont;
	readonly updateChannel: UpdateChannel;
	readonly soundFeedbackEnabled: boolean;
	readonly chatFullWidth: boolean;
	readonly chatOutline: boolean;
	readonly iconStroke: number;
} = {
	language: 'en',
	theme: 'dark',
	chatTextSize: 'medium',
	font: 'inter',
	updateChannel: 'stable',
	soundFeedbackEnabled: false,
	chatFullWidth: false,
	chatOutline: true,
	iconStroke: 1,
};

// The Stroke slider of the @kucedr/icons catalogue.
export const ICON_STROKE = { min: 0.5, max: 3, step: 0.25 } as const;

export type AppThemeColors = Record<string, string>;

export interface AppThemeData {
	readonly themeMode: AppTheme;
	readonly isDark: boolean;
	readonly colors: AppThemeColors;
}

export interface AppLaunchState {
	readonly launchCount: number;
	readonly isFirstLaunch: boolean;
}

export interface UrlMetadata {
	readonly title: string;
	readonly description: string;
	readonly image: string;
	readonly favicon: string;
}

export const SHORTCUTS = [
	{ id: 'commandMenu', area: 'app', target: 'renderer', labelKey: 'commandMenu', accelerator: 'CmdOrCtrl+F', mac: '⌘F', win: 'Ctrl+F', linux: 'Ctrl+F' },
	{ id: 'settings', area: 'app', target: 'renderer', labelKey: 'settings', accelerator: 'Cmd+,', mac: '⌘,', win: '', linux: '' },
	{ id: 'newChat', area: 'chat', target: 'renderer', labelKey: 'newChat', accelerator: 'CmdOrCtrl+N', mac: '⌘N', win: 'Ctrl+N', linux: 'Ctrl+N' },
	{ id: 'focusComposer', area: 'chat', target: 'renderer', labelKey: 'focusComposer', accelerator: 'CmdOrCtrl+/', mac: '⌘/', win: 'Ctrl+/', linux: 'Ctrl+/' },
	{ id: 'dictate', area: 'chat', target: 'renderer', labelKey: 'dictate', accelerator: 'CmdOrCtrl+Shift+D', mac: '⌘⇧D', win: 'Ctrl+Shift+D', linux: 'Ctrl+Shift+D' },
	{ id: 'chatHistory', area: 'chat', target: 'renderer', labelKey: 'chatHistory', accelerator: 'CmdOrCtrl+D', mac: '⌘D', win: 'Ctrl+D', linux: 'Ctrl+D' },
	{ id: 'newWindow', area: 'app', target: 'menu', labelKey: 'newWindow', accelerator: 'CmdOrCtrl+Shift+N', mac: '⌘⇧N', win: 'Ctrl+Shift+N', linux: 'Ctrl+Shift+N' },
	{ id: 'lockNow', area: 'app', target: 'menu', labelKey: 'lockNow', accelerator: 'CmdOrCtrl+Shift+L', mac: '⌘⇧L', win: 'Ctrl+Shift+L', linux: 'Ctrl+Shift+L' },
	{ id: 'zoomReset', area: 'app', target: 'menu', labelKey: 'zoomReset', accelerator: 'CmdOrCtrl+0', mac: '⌘0', win: 'Ctrl+0', linux: 'Ctrl+0' },
	{ id: 'zoomIn', area: 'app', target: 'menu', labelKey: 'zoomIn', accelerator: 'CmdOrCtrl+Plus', acceleratorAlias: 'CmdOrCtrl+=', mac: '⌘+', win: 'Ctrl++', linux: 'Ctrl++' },
	{ id: 'zoomOut', area: 'app', target: 'menu', labelKey: 'zoomOut', accelerator: 'CmdOrCtrl+-', mac: '⌘−', win: 'Ctrl+-', linux: 'Ctrl+-' },
	{ id: 'back', area: 'app', target: 'menu', labelKey: 'back', accelerator: 'Cmd+[', mac: '⌘[', win: '', linux: '' },
	{ id: 'forward', area: 'app', target: 'menu', labelKey: 'forward', accelerator: 'Cmd+]', mac: '⌘]', win: '', linux: '' },
	{ id: 'editorUndo', area: 'workspace', labelKey: 'editorUndo', tiptapKey: 'Mod-z', mac: '⌘Z', win: 'Ctrl+Z', linux: 'Ctrl+Z' },
	{ id: 'editorRedo', area: 'workspace', labelKey: 'editorRedo', tiptapKey: 'Mod-Shift-z', mac: '⌘⇧Z', win: 'Ctrl+Shift+Z', linux: 'Ctrl+Shift+Z' },
	{ id: 'editorHeading1', area: 'workspace', labelKey: 'editorHeading1', tiptapKey: 'Mod-Alt-1', mac: '⌘⌥1', win: 'Ctrl+Alt+1', linux: 'Ctrl+Alt+1' },
	{ id: 'editorHeading2', area: 'workspace', labelKey: 'editorHeading2', tiptapKey: 'Mod-Alt-2', mac: '⌘⌥2', win: 'Ctrl+Alt+2', linux: 'Ctrl+Alt+2' },
	{ id: 'editorHeading3', area: 'workspace', labelKey: 'editorHeading3', tiptapKey: 'Mod-Alt-3', mac: '⌘⌥3', win: 'Ctrl+Alt+3', linux: 'Ctrl+Alt+3' },
	{ id: 'editorBold', area: 'workspace', labelKey: 'editorBold', tiptapKey: 'Mod-b', mac: '⌘B', win: 'Ctrl+B', linux: 'Ctrl+B' },
	{ id: 'editorItalic', area: 'workspace', labelKey: 'editorItalic', tiptapKey: 'Mod-i', mac: '⌘I', win: 'Ctrl+I', linux: 'Ctrl+I' },
	{ id: 'editorUnderline', area: 'workspace', labelKey: 'editorUnderline', tiptapKey: 'Mod-u', mac: '⌘U', win: 'Ctrl+U', linux: 'Ctrl+U' },
	{ id: 'editorStrikethrough', area: 'workspace', labelKey: 'editorStrikethrough', tiptapKey: 'Mod-Shift-s', mac: '⌘⇧S', win: 'Ctrl+Shift+S', linux: 'Ctrl+Shift+S' },
	{ id: 'editorInlineCode', area: 'workspace', labelKey: 'editorInlineCode', tiptapKey: 'Mod-e', mac: '⌘E', win: 'Ctrl+E', linux: 'Ctrl+E' },
	{ id: 'editorClearFormatting', area: 'workspace', labelKey: 'editorClearFormatting', tiptapKey: 'Mod-\\', mac: '⌘\\', win: 'Ctrl+\\', linux: 'Ctrl+\\' },
	{ id: 'editorBulletedList', area: 'workspace', labelKey: 'editorBulletedList', tiptapKey: 'Mod-Shift-8', mac: '⌘⇧8', win: 'Ctrl+Shift+8', linux: 'Ctrl+Shift+8' },
	{ id: 'editorNumberedList', area: 'workspace', labelKey: 'editorNumberedList', tiptapKey: 'Mod-Shift-7', mac: '⌘⇧7', win: 'Ctrl+Shift+7', linux: 'Ctrl+Shift+7' },
	{ id: 'editorTaskList', area: 'workspace', labelKey: 'editorTaskList', tiptapKey: 'Mod-Shift-9', mac: '⌘⇧9', win: 'Ctrl+Shift+9', linux: 'Ctrl+Shift+9' },
	{ id: 'editorQuote', area: 'workspace', labelKey: 'editorQuote', tiptapKey: 'Mod-Shift-b', mac: '⌘⇧B', win: 'Ctrl+Shift+B', linux: 'Ctrl+Shift+B' },
	{ id: 'editorCodeBlock', area: 'workspace', labelKey: 'editorCodeBlock', tiptapKey: 'Mod-Alt-c', mac: '⌘⌥C', win: 'Ctrl+Alt+C', linux: 'Ctrl+Alt+C' },
	{ id: 'editorSave', area: 'workspace', labelKey: 'editorSave', tiptapKey: 'Mod-s', mac: '⌘S', win: 'Ctrl+S', linux: 'Ctrl+S' },
	{ id: 'editorLink', area: 'workspace', labelKey: 'editorLink', tiptapKey: 'Mod-k', mac: '⌘K', win: 'Ctrl+K', linux: 'Ctrl+K' },
	{ id: 'editorInsertFile', area: 'workspace', labelKey: 'editorInsertFile', tiptapKey: 'Mod-Shift-i', mac: '⌘⇧I', win: 'Ctrl+Shift+I', linux: 'Ctrl+Shift+I' },
	{ id: 'browserNewTab', area: 'browser', target: 'tab', labelKey: 'browserNewTab', accelerator: 'CmdOrCtrl+T', mac: '⌘T', win: 'Ctrl+T', linux: 'Ctrl+T' },
	{ id: 'browserCloseTab', area: 'browser', target: 'tab', labelKey: 'browserCloseTab', accelerator: 'CmdOrCtrl+W', mac: '⌘W', win: 'Ctrl+W', linux: 'Ctrl+W' },
	{ id: 'browserReopenTab', area: 'browser', target: 'tab', labelKey: 'browserReopenTab', accelerator: 'CmdOrCtrl+Shift+T', mac: '⌘⇧T', win: 'Ctrl+Shift+T', linux: 'Ctrl+Shift+T' },
	{ id: 'browserNextTab', area: 'browser', target: 'tab', labelKey: 'browserNextTab', accelerator: 'Ctrl+Tab', mac: '⌃⇥', win: 'Ctrl+Tab', linux: 'Ctrl+Tab' },
	{ id: 'browserPreviousTab', area: 'browser', target: 'tab', labelKey: 'browserPreviousTab', accelerator: 'Ctrl+Shift+Tab', mac: '⌃⇧⇥', win: 'Ctrl+Shift+Tab', linux: 'Ctrl+Shift+Tab' },
	{ id: 'browserSelectTab', area: 'browser', target: 'tab', labelKey: 'browserSelectTab', accelerator: 'CmdOrCtrl+Digit', mac: '⌘1 – ⌘9', win: 'Ctrl+1 – Ctrl+9', linux: 'Ctrl+1 – Ctrl+9' },
	{ id: 'browserAddress', area: 'browser', target: 'tab', labelKey: 'browserAddress', accelerator: 'CmdOrCtrl+L', mac: '⌘L', win: 'Ctrl+L', linux: 'Ctrl+L' },
	{ id: 'browserReload', area: 'browser', target: 'tab', labelKey: 'browserReload', accelerator: 'CmdOrCtrl+R', mac: '⌘R', win: 'Ctrl+R', linux: 'Ctrl+R' },
	{ id: 'browserHardReload', area: 'browser', target: 'tab', labelKey: 'browserHardReload', accelerator: 'CmdOrCtrl+Shift+R', mac: '⌘⇧R', win: 'Ctrl+Shift+R', linux: 'Ctrl+Shift+R' },
	{ id: 'browserInspect', area: 'browser', target: 'tab', labelKey: 'browserInspect', accelerator: 'F12', mac: 'F12', win: 'F12', linux: 'F12' },
	{ id: 'browserFind', area: 'browser', target: 'page', labelKey: 'browserFind', accelerator: 'CmdOrCtrl+F', mac: '⌘F', win: 'Ctrl+F', linux: 'Ctrl+F' },
	{ id: 'browserFindNext', area: 'browser', target: 'page', labelKey: 'browserFindNext', accelerator: 'CmdOrCtrl+G', mac: '⌘G', win: 'Ctrl+G', linux: 'Ctrl+G' },
	{ id: 'browserFindPrevious', area: 'browser', target: 'page', labelKey: 'browserFindPrevious', accelerator: 'CmdOrCtrl+Shift+G', mac: '⌘⇧G', win: 'Ctrl+Shift+G', linux: 'Ctrl+Shift+G' },
	{ id: 'browserBookmark', area: 'browser', target: 'page', labelKey: 'browserBookmark', accelerator: 'CmdOrCtrl+D', mac: '⌘D', win: 'Ctrl+D', linux: 'Ctrl+D' },
	{ id: 'browserSave', area: 'browser', target: 'page', labelKey: 'browserSave', accelerator: 'CmdOrCtrl+S', mac: '⌘S', win: 'Ctrl+S', linux: 'Ctrl+S' },
	{ id: 'browserPrint', area: 'browser', target: 'page', labelKey: 'browserPrint', accelerator: 'CmdOrCtrl+P', mac: '⌘P', win: 'Ctrl+P', linux: 'Ctrl+P' },
	{ id: 'browserZoomIn', area: 'browser', target: 'page', labelKey: 'browserZoomIn', accelerator: 'CmdOrCtrl+Plus', mac: '⌘+', win: 'Ctrl++', linux: 'Ctrl++' },
	{ id: 'browserZoomOut', area: 'browser', target: 'page', labelKey: 'browserZoomOut', accelerator: 'CmdOrCtrl+-', mac: '⌘−', win: 'Ctrl+-', linux: 'Ctrl+-' },
	{ id: 'browserZoomReset', area: 'browser', target: 'page', labelKey: 'browserZoomReset', accelerator: 'CmdOrCtrl+0', mac: '⌘0', win: 'Ctrl+0', linux: 'Ctrl+0' },
	{ id: 'browserMoveTabLeft', area: 'browser', labelKey: 'browserMoveTabLeft', tiptapKey: 'Mod-Shift-ArrowLeft', mac: '⌘⇧←', win: 'Ctrl+Shift+←', linux: 'Ctrl+Shift+←' },
	{ id: 'browserMoveTabRight', area: 'browser', labelKey: 'browserMoveTabRight', tiptapKey: 'Mod-Shift-ArrowRight', mac: '⌘⇧→', win: 'Ctrl+Shift+→', linux: 'Ctrl+Shift+→' },
	{ id: 'terminalToggle', area: 'terminal', labelKey: 'terminalToggle', mac: '⌃`', win: 'Ctrl+`', linux: 'Ctrl+`' },
	{ id: 'terminalNew', area: 'terminal', command: 'new', labelKey: 'terminalNew', mac: '⌘T', win: 'Ctrl+Shift+T', linux: 'Ctrl+Shift+T' },
	{ id: 'terminalClose', area: 'terminal', command: 'close', labelKey: 'terminalClose', mac: '⌘W', win: 'Ctrl+Shift+W', linux: 'Ctrl+Shift+W' },
	{ id: 'terminalSplitRight', area: 'terminal', command: 'splitRight', labelKey: 'terminalSplitRight', mac: '⌘D', win: 'Ctrl+Shift+E', linux: 'Ctrl+Shift+E' },
	{ id: 'terminalSplitDown', area: 'terminal', command: 'splitDown', labelKey: 'terminalSplitDown', mac: '⌘⇧D', win: 'Ctrl+Shift+O', linux: 'Ctrl+Shift+O' },
	{ id: 'terminalMaximize', area: 'terminal', command: 'maximize', labelKey: 'terminalMaximize', mac: '⌘⇧↩', win: 'Ctrl+Shift+Enter', linux: 'Ctrl+Shift+Enter' },
	{ id: 'terminalPanes', area: 'terminal', labelKey: 'terminalPanes', mac: '⌘⌥← → ↑ ↓', win: 'Ctrl+Alt+← → ↑ ↓', linux: 'Ctrl+Alt+← → ↑ ↓' },
	{ id: 'terminalNext', area: 'terminal', command: 'nextTerminal', labelKey: 'terminalNext', mac: '⌘⇧]', win: 'Ctrl+PageDown', linux: 'Ctrl+PageDown' },
	{ id: 'terminalPrevious', area: 'terminal', command: 'previousTerminal', labelKey: 'terminalPrevious', mac: '⌘⇧[', win: 'Ctrl+PageUp', linux: 'Ctrl+PageUp' },
	{ id: 'terminalFind', area: 'terminal', command: 'find', labelKey: 'terminalFind', mac: '⌘F', win: 'Ctrl+Shift+F', linux: 'Ctrl+Shift+F' },
	{ id: 'terminalPreviousCommand', area: 'terminal', command: 'previousCommand', labelKey: 'terminalPreviousCommand', mac: '⌘↑', win: 'Ctrl+↑', linux: 'Ctrl+↑' },
	{ id: 'terminalNextCommand', area: 'terminal', command: 'nextCommand', labelKey: 'terminalNextCommand', mac: '⌘↓', win: 'Ctrl+↓', linux: 'Ctrl+↓' },
	{ id: 'terminalRecent', area: 'terminal', command: 'recent', labelKey: 'terminalRecent', mac: '⌃⌥R', win: 'Ctrl+Alt+R', linux: 'Ctrl+Alt+R' },
	{ id: 'terminalNewline', area: 'terminal', command: 'newline', labelKey: 'terminalNewline', mac: '⇧↩', win: 'Shift+Enter', linux: 'Shift+Enter' },
	{ id: 'terminalCopy', area: 'terminal', command: 'copy', labelKey: 'terminalCopy', mac: '⌘C', win: 'Ctrl+Shift+C', linux: 'Ctrl+Shift+C' },
	{ id: 'terminalPaste', area: 'terminal', command: 'paste', labelKey: 'terminalPaste', mac: '⌘V', win: 'Ctrl+V', linux: 'Ctrl+Shift+V' },
	{ id: 'terminalClear', area: 'terminal', command: 'clear', labelKey: 'terminalClear', mac: '⌘K', win: 'Ctrl+Shift+K', linux: 'Ctrl+Shift+K' },
	{ id: 'terminalZoomIn', area: 'terminal', command: 'zoomIn', labelKey: 'terminalZoomIn', mac: '⌘+', win: 'Ctrl++', linux: 'Ctrl++' },
	{ id: 'terminalZoomOut', area: 'terminal', command: 'zoomOut', labelKey: 'terminalZoomOut', mac: '⌘−', win: 'Ctrl+-', linux: 'Ctrl+-' },
	{ id: 'terminalZoomReset', area: 'terminal', command: 'zoomReset', labelKey: 'terminalZoomReset', mac: '⌘0', win: 'Ctrl+0', linux: 'Ctrl+0' },
	{ id: 'terminalDictate', area: 'terminal', command: 'dictate', labelKey: 'terminalDictate', mac: '⌘⇧M', win: 'Ctrl+Shift+M', linux: 'Ctrl+Shift+M' },
] as const;

export type ShortcutId = (typeof SHORTCUTS)[number]['id'];
export type ShortcutArea = (typeof SHORTCUTS)[number]['area'];

export function getShortcutLabel(id: ShortcutId, platform: 'mac' | 'win' | 'linux'): string {
	return SHORTCUTS.find((shortcut) => shortcut.id === id)?.[platform] ?? '';
}

export function getShortcutAccelerator(id: ShortcutId, alias = false): string | undefined {
	const shortcut = SHORTCUTS.find((item) => item.id === id);
	return alias ? ('acceleratorAlias' in shortcut! ? shortcut.acceleratorAlias : undefined) : ('accelerator' in shortcut! ? shortcut.accelerator : undefined);
}

export interface ModelModuleSettings {
	providerId: string;
	modelId: string;
	options?: Record<string, unknown>;
}

export type AssistantSettings = ModelModuleSettings;

export interface AgentModuleOptions {
	agentRuntime?: string;
	[key: string]: unknown;
}

export interface TaskSettings {
	allowedTaskTypes?: string[];
	defaultConcurrency?: number;
}

export interface AgentToolPolicy {
	profile?: 'minimal' | 'coding' | 'messaging' | 'full';
	allow?: string[];
	alsoAllow?: string[];
	deny?: string[];
	fs?: { workspaceOnly?: boolean; writeWorkspaceOnly?: boolean; readOnly?: boolean };
	exec?: Record<string, unknown>;
}

export interface AgentConfig {
	id: string;
	default?: boolean;
	name?: string;
	workspace?: string;
	model?: {
		providerId?: string;
		modelId?: string;
	};
	skills?: string[];
	tools?: AgentToolPolicy;
}

export type AgentRoutePeerKind = 'direct' | 'group' | 'channel' | 'thread';

export interface AgentRoutePeer {
	kind: AgentRoutePeerKind;
	id: string;
}

export interface AgentParentRoutePeer {
	kind: Exclude<AgentRoutePeerKind, 'thread'>;
	id: string;
}

export type AgentRouteSessionScope =
	| 'main'
	| 'per-peer'
	| 'per-channel-peer'
	| 'per-account-channel-peer';

export interface AgentRouteBinding {
	agentId: string;
	match: {
		channel?: string;
		accountId?: string;
		peer?: AgentRoutePeer;
		parentPeer?: AgentParentRoutePeer;
		roleIds?: string[];
	};
	session?: {
		scope?: AgentRouteSessionScope;
	};
}

export interface AgentsSettings {
	agents: AgentConfig[];
	bindings: AgentRouteBinding[];
}

export type AgentRoutingSettings = AgentsSettings;
