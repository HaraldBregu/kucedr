import { webUtils } from 'electron';
import { typedInvokeUnwrap, typedOn, typedSend } from '../shared/ipc_types';
import { AgentChannels, AppChannels } from '../shared/ipc_channels_definitions';
import type { AppApi } from './index.d';
import type { AppThemeData } from '../shared/app_types';
import { optionalTrimmedString } from './normalize';
import type { AppStoreValue } from '../shared/app_store_types';

export const app: AppApi = {
	onShortcut: (callback) => typedOn(AppChannels.shortcut, callback),
	getPrivacy: () => typedInvokeUnwrap(AppChannels.getPrivacy),
	messagingStatus: () => typedInvokeUnwrap(AppChannels.messagingStatus),
	messagingSet: (enabled) => typedInvokeUnwrap(AppChannels.messagingSet, enabled),
	channelsState: () => typedInvokeUnwrap(AppChannels.channelsState),
	channelsEnable: (id, enabled) => typedInvokeUnwrap(AppChannels.channelsEnable, id, enabled),
	channelsCode: (id) => typedInvokeUnwrap(AppChannels.channelsCode, id),
	channelsUnlink: (id, sender) => typedInvokeUnwrap(AppChannels.channelsUnlink, id, sender),
	channelsAdd: (plugin) => typedInvokeUnwrap(AppChannels.channelsAdd, plugin),
	channelsRemove: (id) => typedInvokeUnwrap(AppChannels.channelsRemove, id),
	channelsPicks: (id, picks) => typedInvokeUnwrap(AppChannels.channelsPicks, id, picks),
	channelsBot: (id, bot) => typedInvokeUnwrap(AppChannels.channelsBot, id, bot),
	onChannelsChanged: (callback) => typedOn(AppChannels.channelsChanged, callback),
	setPrivacy: (enabled) => typedInvokeUnwrap(AppChannels.setPrivacy, enabled),
	onPrivacyChanged: (callback) => typedOn(AppChannels.privacyChanged, callback),
	restart: () => typedInvokeUnwrap(AppChannels.restart),
	getVault: () => typedInvokeUnwrap(AppChannels.getVault),
	setVault: (enabled) => typedInvokeUnwrap(AppChannels.setVault, enabled),
	getAppStoreValue: <T extends AppStoreValue = AppStoreValue>(
		key: string
	): Promise<T | undefined> => {
		return typedInvokeUnwrap(AppChannels.getAppStoreValue, key) as Promise<T | undefined>;
	},
	setAppStoreValue: (key, value) => {
		return typedInvokeUnwrap(AppChannels.setAppStoreValue, key, value);
	},
	deleteAppStoreValue: (key) => {
		return typedInvokeUnwrap(AppChannels.deleteAppStoreValue, key);
	},
	readAppStoreFile: (path) => {
		return typedInvokeUnwrap(AppChannels.readAppStoreFile, path);
	},
	writeAppStoreFile: (path, data) => {
		return typedInvokeUnwrap(AppChannels.writeAppStoreFile, path, data);
	},
	deleteAppStoreFile: (path) => {
		return typedInvokeUnwrap(AppChannels.deleteAppStoreFile, path);
	},
	models: () => {
		return typedInvokeUnwrap(AppChannels.models);
	},
	vectorDatabases: () => {
		return typedInvokeUnwrap(AppChannels.vectorDatabases);
	},
	storages: () => {
		return typedInvokeUnwrap(AppChannels.storages);
	},
	mcps: () => {
		return typedInvokeUnwrap(AppChannels.mcps);
	},
	onModelsChanged: (callback: () => void): (() => void) => {
		return typedOn(AppChannels.modelsChanged, callback);
	},
	getPathForFile: (file: File, picked = false): string => {
		const filePath = webUtils.getPathForFile(file);
		if (filePath && picked) typedSend(AgentChannels.pickPromptFile, filePath);
		return filePath;
	},
	openAppDataFolder: (): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.openAppDataFolder);
	},
	openDataFolder: (): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.openDataFolder);
	},
	getActivity: () => {
		return typedInvokeUnwrap(AppChannels.getActivity);
	},
	openProvidersFolder: (): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.openProvidersFolder);
	},
	openExternalUrl: (url: string): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.openExternalUrl, url);
	},
	unfurlUrl: (url: string) => {
		return typedInvokeUnwrap(AppChannels.unfurlUrl, url);
	},
	setTrayEnabled: (enabled: boolean): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.setTrayEnabled, enabled);
	},
	getTrayEnabled: (): Promise<boolean> => {
		return typedInvokeUnwrap(AppChannels.getTrayEnabled);
	},
	getLaunchState: () => {
		return typedInvokeUnwrap(AppChannels.getLaunchState);
	},
	onTrayEnabledChanged: (callback: (enabled: boolean) => void): (() => void) => {
		return typedOn(AppChannels.trayEnabledChanged, callback);
	},
	getAvailableUpdate: () => {
		return typedInvokeUnwrap(AppChannels.getAvailableUpdate);
	},
	installUpdate: () => {
		return typedInvokeUnwrap(AppChannels.installUpdate);
	},
	onUpdateAvailable: (callback: (version: string | null) => void): (() => void) => {
		return typedOn(AppChannels.updateAvailable, callback);
	},
	setUpdateChannel: (channel) => typedInvokeUnwrap(AppChannels.setUpdateChannel, channel),
	getUpdateChannel: () => typedInvokeUnwrap(AppChannels.getUpdateChannel),
	setChatFullWidth: (enabled: boolean): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.setChatFullWidth, enabled);
	},
	getChatFullWidth: (): Promise<boolean> => {
		return typedInvokeUnwrap(AppChannels.getChatFullWidth);
	},
	onChatFullWidthChanged: (callback: (enabled: boolean) => void): (() => void) => {
		return typedOn(AppChannels.chatFullWidthChanged, callback);
	},
	setKeepAwake: (enabled: boolean): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.setKeepAwake, enabled);
	},
	getKeepAwake: (): Promise<boolean> => {
		return typedInvokeUnwrap(AppChannels.getKeepAwake);
	},
	onKeepAwakeChanged: (callback: (enabled: boolean) => void): (() => void) => {
		return typedOn(AppChannels.keepAwakeChanged, callback);
	},
	setTerminalFollows: (enabled: boolean): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.setTerminalFollows, enabled);
	},
	getTerminalFollows: (): Promise<boolean> => {
		return typedInvokeUnwrap(AppChannels.getTerminalFollows);
	},
	onTerminalFollowsChanged: (callback: (enabled: boolean) => void): (() => void) => {
		return typedOn(AppChannels.terminalFollowsChanged, callback);
	},
	getLock: () => typedInvokeUnwrap(AppChannels.getLock),
	setLock: (update) => typedInvokeUnwrap(AppChannels.setLock, update),
	remoteImage: (url) => typedInvokeUnwrap(AppChannels.remoteImage, url),
	getSites: () => typedInvokeUnwrap(AppChannels.getSites),
	setSites: (sites) => typedInvokeUnwrap(AppChannels.setSites, sites),
	getMask: () => typedInvokeUnwrap(AppChannels.getMask),
	setMask: (settings) => typedInvokeUnwrap(AppChannels.setMask, settings),
	getKeepLess: () => typedInvokeUnwrap(AppChannels.getKeepLess),
	setKeepLess: (enabled) => typedInvokeUnwrap(AppChannels.setKeepLess, enabled),
	getPriceOverride: (providerId, modelId) =>
		typedInvokeUnwrap(AppChannels.getPriceOverride, providerId, modelId),
	setPriceOverride: (providerId, modelId, override) =>
		typedInvokeUnwrap(AppChannels.setPriceOverride, providerId, modelId, override),
	hidden: (text) => typedInvokeUnwrap(AppChannels.hidden, text),
	unlock: (passphrase) => typedInvokeUnwrap(AppChannels.unlock, passphrase),
	unlockWithTouchId: () => typedInvokeUnwrap(AppChannels.unlockWithTouchId),
	resetLock: () => typedInvokeUnwrap(AppChannels.resetLock),
	unlockWithHello: () => typedInvokeUnwrap(AppChannels.unlockWithHello),
	refreshHello: () => typedInvokeUnwrap(AppChannels.refreshHello),
	lockNow: () => typedInvokeUnwrap(AppChannels.lockNow),
	onLockChanged: (callback) => typedOn(AppChannels.lockChanged, callback),
	setSoundFeedbackEnabled: (enabled: boolean): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.setSoundFeedbackEnabled, enabled);
	},
	getSoundFeedbackEnabled: (): Promise<boolean> => {
		return typedInvokeUnwrap(AppChannels.getSoundFeedbackEnabled);
	},
	onSoundFeedbackEnabledChanged: (callback: (enabled: boolean) => void): (() => void) => {
		return typedOn(AppChannels.soundFeedbackEnabledChanged, callback);
	},
	notify: (body: string): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.notify, body);
	},
	setNotificationsEnabled: (enabled: boolean): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.setNotificationsEnabled, enabled);
	},
	getNotificationsEnabled: (): Promise<boolean> => {
		return typedInvokeUnwrap(AppChannels.getNotificationsEnabled);
	},
	setChatOutline: (enabled: boolean): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.setChatOutline, enabled);
	},
	getChatOutline: (): Promise<boolean> => {
		return typedInvokeUnwrap(AppChannels.getChatOutline);
	},
	onChatOutlineChanged: (callback: (enabled: boolean) => void): (() => void) => {
		return typedOn(AppChannels.chatOutlineChanged, callback);
	},
	setAnonymousMode: (sessionId, enabled) => typedInvokeUnwrap(AppChannels.setAnonymousMode, sessionId, enabled),
	getAnonymousMode: (sessionId) => typedInvokeUnwrap(AppChannels.getAnonymousMode, sessionId),
	setChatTextSize: (size) => typedInvokeUnwrap(AppChannels.setChatTextSize, size),
	getChatTextSize: () => typedInvokeUnwrap(AppChannels.getChatTextSize),
	onChatTextSizeChanged: (callback) => typedOn(AppChannels.chatTextSizeChanged, callback),
	setFont: (font) => typedInvokeUnwrap(AppChannels.setFont, font),
	getFont: () => typedInvokeUnwrap(AppChannels.getFont),
	onFontChanged: (callback) => typedOn(AppChannels.fontChanged, callback),
	setIconStroke: (stroke) => typedInvokeUnwrap(AppChannels.setIconStroke, stroke),
	getIconStroke: () => typedInvokeUnwrap(AppChannels.getIconStroke),
	onIconStrokeChanged: (callback) => typedOn(AppChannels.iconStrokeChanged, callback),
	onLanguageChanged: (callback) => typedOn(AppChannels.languageChanged, callback),
	setZoomFactor: (factor) => typedInvokeUnwrap(AppChannels.setZoomFactor, factor),
	getZoomFactor: () => typedInvokeUnwrap(AppChannels.getZoomFactor),
	onZoomFactorChanged: (callback) => typedOn(AppChannels.zoomFactorChanged, callback),
	getWorkspaceImageModel: () => typedInvokeUnwrap(AppChannels.getWorkspaceImageModel),
	getSidebarTranslucency: () => typedInvokeUnwrap(AppChannels.getSidebarTranslucency),
	setSidebarTranslucency: (enabled) => typedInvokeUnwrap(AppChannels.setSidebarTranslucency, enabled),
	setWorkspaceImageModel: (model) => typedInvokeUnwrap(AppChannels.setWorkspaceImageModel, model),
	getWorkspaceVoiceModel: () => typedInvokeUnwrap(AppChannels.getWorkspaceVoiceModel),
	setWorkspaceVoiceModel: (model) => typedInvokeUnwrap(AppChannels.setWorkspaceVoiceModel, model),
	getWorkspaceModelOptions: () => typedInvokeUnwrap(AppChannels.getWorkspaceModelOptions),
	setWorkspaceModelOption: (option) => typedInvokeUnwrap(AppChannels.setWorkspaceModelOption, option),
	getWorkspaceModel: () => typedInvokeUnwrap(AppChannels.getWorkspaceModel),
	setWorkspaceModel: (model) => typedInvokeUnwrap(AppChannels.setWorkspaceModel, model),
	setWorkspaceWideContent: (enabled: boolean): Promise<void> => {
		return typedInvokeUnwrap(AppChannels.setWorkspaceWideContent, enabled);
	},
	exportDocument: (name, format, content) => typedInvokeUnwrap(AppChannels.exportDocument, name, format, content),
	getWorkspaceWideContent: (): Promise<boolean> => {
		return typedInvokeUnwrap(AppChannels.getWorkspaceWideContent);
	},
	setWorkspaceReader: (reader) => {
		return typedInvokeUnwrap(AppChannels.setWorkspaceReader, reader);
	},
	getWorkspaceReader: () => {
		return typedInvokeUnwrap(AppChannels.getWorkspaceReader);
	},
	setLanguage: (language) => {
		return typedInvokeUnwrap(AppChannels.setLanguage, language);
	},
	getLanguage: () => {
		return typedInvokeUnwrap(AppChannels.getLanguage);
	},
	setTheme: (theme) => {
		return typedInvokeUnwrap(AppChannels.setTheme, theme);
	},
	getTheme: () => {
		return typedInvokeUnwrap(AppChannels.getTheme);
	},
	themes: () => typedInvokeUnwrap(AppChannels.themes),
	getSelectedTheme: () => typedInvokeUnwrap(AppChannels.getSelectedTheme),
	setSelectedTheme: (selection) => typedInvokeUnwrap(AppChannels.setSelectedTheme, selection),
	onThemesChanged: (callback) => typedOn(AppChannels.themesChanged, callback),
	getThemeData: () => {
		return typedInvokeUnwrap(AppChannels.getThemeData);
	},
	getSandboxStatus: () => {
		return typedInvokeUnwrap(AppChannels.getSandboxStatus);
	},
	setupSandbox: () => {
		return typedInvokeUnwrap(AppChannels.setupSandbox);
	},
	onThemeModeChanged: (callback: (theme: AppThemeData) => void): (() => void) => {
		return typedOn(AppChannels.themeModeChanged, callback);
	},
	onMicrophoneInputChanged: (callback) => typedOn(AppChannels.microphoneInputChanged, callback),
	getMicrophoneInputId: () => {
		return typedInvokeUnwrap(AppChannels.getMicrophoneInputId);
	},
	setMicrophoneInputId: (inputId) => {
		return typedInvokeUnwrap(AppChannels.setMicrophoneInputId, inputId);
	},
	getMicrophonePermission: () => {
		return typedInvokeUnwrap(AppChannels.getMicrophonePermission);
	},
	requestMicrophonePermission: () => {
		return typedInvokeUnwrap(AppChannels.requestMicrophonePermission);
	},
	openSystemPreference: (pane) => {
		return typedInvokeUnwrap(AppChannels.openSystemPreference, pane);
	},
	getCameraPermission: () => {
		return typedInvokeUnwrap(AppChannels.getCameraPermission);
	},
	requestCameraPermission: () => {
		return typedInvokeUnwrap(AppChannels.requestCameraPermission);
	},
	getScreenCapturePermission: () => {
		return typedInvokeUnwrap(AppChannels.getScreenCapturePermission);
	},
	requestScreenCapturePermission: () => {
		return typedInvokeUnwrap(AppChannels.requestScreenCapturePermission);
	},
	requestNotificationPermission: () => {
		return typedInvokeUnwrap(AppChannels.requestNotificationPermission);
	},
	requestLocalNetworkPermission: () => {
		return typedInvokeUnwrap(AppChannels.requestLocalNetworkPermission);
	},
	asksForLocalNetwork:
		process.platform === 'darwin' && Number.parseInt(process.getSystemVersion(), 10) >= 15,
	openVideo: (path: string): Promise<void> => {
		const normalizedPath = optionalTrimmedString(path);
		if (!normalizedPath) throw new Error('Invalid video path.');
		return typedInvokeUnwrap(AppChannels.openVideo, normalizedPath);
	},
	showImageContextMenu: (path: string): Promise<void> => {
		const normalizedPath = optionalTrimmedString(path);
		if (!normalizedPath) throw new Error('Invalid image path.');
		return typedInvokeUnwrap(AppChannels.showImageContextMenu, normalizedPath);
	},
	showVideoContextMenu: (path: string): Promise<void> => {
		const normalizedPath = optionalTrimmedString(path);
		if (!normalizedPath) throw new Error('Invalid video path.');
		return typedInvokeUnwrap(AppChannels.showVideoContextMenu, normalizedPath);
	},
	showAudioContextMenu: (path: string): Promise<void> => {
		const normalizedPath = optionalTrimmedString(path);
		if (!normalizedPath) throw new Error('Invalid audio path.');
		return typedInvokeUnwrap(AppChannels.showAudioContextMenu, normalizedPath);
	},
	uploadProvider: (): Promise<string | null> => {
		return typedInvokeUnwrap(AppChannels.uploadProvider);
	},
};
