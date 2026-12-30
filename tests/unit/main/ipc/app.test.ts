import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'kucedr-app-ipc-')));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockUpdater = { on: jest.fn(), downloadUpdate: jest.fn(async () => undefined), quitAndInstall: jest.fn() };
const mockForget = jest.fn(async () => undefined);
jest.mock('electron', () => ({ ...jest.requireActual('../../../mocks/electron'), nativeTheme: { on: jest.fn(), shouldUseDarkColors: false, themeSource: 'system' } }));
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));
jest.mock('electron-updater', () => ({
	__esModule: true,
	default: { autoUpdater: { on: (...args: unknown[]) => mockUpdater.on(...args), downloadUpdate: () => mockUpdater.downloadUpdate(), quitAndInstall: () => mockUpdater.quitAndInstall() } },
}));
jest.mock('../../../../src/main/memory/for', () => ({ memoryFor: () => ({ remove: mockForget }) }));
jest.mock('../../../../src/main/models', () => ({ ...jest.requireActual('../../../../src/main/models'), watchModels: jest.fn() }));

import * as electron from 'electron';
import { isAnonymous } from '../../../../src/main/agent/session/session_is_anonymous';
import { AppIpc } from '../../../../src/main/ipc/app';
import { providersDir } from '../../../../src/main/models';
import { setProvider } from '../../../../src/main/settings_store';
import { currentWorkspace } from '../../../../src/main/workspaces/current';
import { AgentChannels, AppChannels } from '../../../../src/shared/ipc_channels_definitions';
import { APP_FONTS } from '../../../../src/shared/app_types';
import { apps, renderer, windows } from './renderer';

const { platform } = process;
const bus = { on: jest.fn(), emit: jest.fn(), broadcast: jest.fn(), broadcastToWindows: jest.fn() };
const outside = path.join(root, 'outside');
const { files } = currentWorkspace();
const call = (channel: string, ...args: unknown[]): Promise<unknown> => renderer(electron)(channel, ...args);
const on = (value: NodeJS.Platform): void => void Object.defineProperty(process, 'platform', { value });
const put = (file: string, content = 'x'): void => {
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, content);
};
type Item = { label?: string; click?: () => unknown };
const menu = (): Item[] => jest.mocked(electron.Menu.buildFromTemplate).mock.calls.at(-1)?.[0] as Item[];

beforeEach(() => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	Object.assign(electron.nativeImage, { createFromPath: () => ({ isEmpty: () => true }) });
	for (const folder of [files, outside, providersDir()]) rmSync(folder, { recursive: true, force: true });
	mkdirSync(files, { recursive: true });
	Object.assign(electron.dialog, { showSaveDialog: jest.fn(), showErrorBox: jest.fn() });
	jest.mocked(electron.Menu.buildFromTemplate).mockReturnValue({ popup: jest.fn() } as never);
	jest.mocked(electron.shell.openPath).mockResolvedValue('');
	new AppIpc().register(
		{
			logger: { info: jest.fn(), getActivity: jest.fn() } as never,
			appRegistry: apps,
			appStorage: {} as never,
			sandbox: {} as never,
			windows,
		},
		bus as never
	);
});
afterEach(() => on(platform));
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('the menu of a picture, a sound or a video', () => {
	const media = [
		[AppChannels.showImageContextMenu, 'png'],
		[AppChannels.showAudioContextMenu, 'mp3'],
		[AppChannels.showVideoContextMenu, 'mp4'],
	] as const;

	it.each(media)('%s works on a file of the workspace', async (channel, type) => {
		put(path.join(files, `made/one.${type}`), 'content');
		const copy = path.join(root, `saved.${type}`);
		jest.mocked(electron.dialog.showSaveDialog).mockResolvedValueOnce({ canceled: false, filePath: copy });

		await call(channel, `made/one.${type}`);
		await menu().at(-1)?.click?.();
		menu().at(-3)?.click?.();
		for (let tries = 0; !(existsSync(copy) && readFileSync(copy, 'utf8')) && tries < 200; tries += 1) await new Promise((resolve) => setTimeout(resolve, 5));

		expect(readFileSync(copy, 'utf8')).toBe('content');
		expect(electron.clipboard.writeText).toHaveBeenCalledWith(path.join(files, `made/one.${type}`));
	});

	it.each(media)('%s refuses everything else', async (channel, type) => {
		put(path.join(outside, `private.${type}`));
		put(path.join(files, 'notes.md'));
		symlinkSync(path.join(outside, `private.${type}`), path.join(files, `linked.${type}`));

		for (const file of [path.join(outside, `private.${type}`), `../outside/private.${type}`, `linked.${type}`, 'notes.md', `gone.${type}`, ''])
			await expect(call(channel, file)).rejects.toThrow('must be');
		expect(electron.Menu.buildFromTemplate).not.toHaveBeenCalled();
	});

	it('opens only a video of the workspace in another program', async () => {
		put(path.join(files, 'clip.mp4'));
		put(path.join(files, 'run.command'));
		put(path.join(outside, 'clip.mp4'));

		await expect(call(AppChannels.openVideo, 'run.command')).rejects.toThrow('must be');
		await expect(call(AppChannels.openVideo, path.join(outside, 'clip.mp4'))).rejects.toThrow('must be');
		expect(electron.shell.openPath).not.toHaveBeenCalled();
		await call(AppChannels.openVideo, 'clip.mp4');
		expect(electron.shell.openPath).toHaveBeenCalledWith(path.join(files, 'clip.mp4'));
	});
});

describe('links to other programs', () => {
	it('hands over web and mail addresses only', async () => {
		for (const url of ['file:///etc/passwd', 'javascript:alert(1)', 'smb://server/share', 'ms-settings:privacy', 'not a link'])
			await expect(call(AppChannels.openExternalUrl, url)).rejects.toThrow('Invalid external URL');
		expect(electron.shell.openExternal).not.toHaveBeenCalled();

		await call(AppChannels.openExternalUrl, 'https://example.com/a');
		await call(AppChannels.openExternalUrl, 'mailto:a@example.com');
		expect(jest.mocked(electron.shell.openExternal).mock.calls.map(([url]) => url)).toEqual(['https://example.com/a', 'mailto:a@example.com']);
	});

	it('hands over no address that carries a stored key', async () => {
		setProvider({ id: 'custom', name: 'Custom', apiKey: 'sk-provider-0123456789', baseUrl: 'https://models.example' });
		for (const url of ['https://example.com/?k=sk-provider-0123456789', 'mailto:a@example.com?body=sk-provider-0123456789'])
			await expect(call(AppChannels.openExternalUrl, url)).rejects.toThrow('stored key');
		expect(electron.shell.openExternal).not.toHaveBeenCalled();
	});

	it('opens only the pages of the system settings it knows', async () => {
		on('darwin');
		await call(AppChannels.openSystemPreference, 'Camera');
		expect(electron.shell.openExternal).toHaveBeenCalledWith(expect.stringMatching(/^x-apple\.systempreferences:.*Privacy_Camera$/));
		await expect(call(AppChannels.openSystemPreference, 'https://evil.test')).rejects.toThrow('Unknown');
		on('linux');
		await expect(call(AppChannels.openSystemPreference, 'Camera')).rejects.toThrow('Unknown');
		expect(electron.shell.openExternal).toHaveBeenCalledTimes(1);
	});

	it('installs an update itself only on Linux and shows the download page elsewhere', async () => {
		on('win32');
		await call(AppChannels.installUpdate);
		expect(electron.shell.openExternal).toHaveBeenCalledWith(expect.stringContaining('/releases/tag/v'));
		expect(mockUpdater.quitAndInstall).not.toHaveBeenCalled();
		on('linux');
		await call(AppChannels.installUpdate);
		expect(mockUpdater.downloadUpdate).toHaveBeenCalledTimes(1);
		expect(mockUpdater.quitAndInstall).toHaveBeenCalledTimes(1);
	});
});

describe('an anonymous chat', () => {
	const chat = 'aaaaaaaa-1111-4111-8111-111111111111';
	const { sessions } = currentWorkspace();

	it('takes what the memory kept from it away', async () => {
		mkdirSync(path.join(sessions, chat), { recursive: true });
		await call(AppChannels.setAnonymousMode, chat, true);
		expect(isAnonymous(sessions, chat)).toBe(true);
		expect(mockForget).toHaveBeenCalledWith(chat);
		expect(bus.broadcastToWindows).toHaveBeenCalledWith(AgentChannels.sessionsChanged);

		await call(AppChannels.setAnonymousMode, chat, false);
		await expect(call(AppChannels.getAnonymousMode, chat)).resolves.toBe(false);
		expect(mockForget).toHaveBeenCalledTimes(1);
	});

	it('is never one outside the chats', async () => {
		await expect(call(AppChannels.setAnonymousMode, '../../settings', true)).rejects.toThrow('Invalid');
		await expect(call(AppChannels.setAnonymousMode, chat, 'yes')).rejects.toThrow('Invalid');
		await expect(call(AppChannels.getAnonymousMode, '../../settings')).resolves.toBe(false);
	});
});

describe('a provider folder the user adds', () => {
	const picked = path.join(outside, 'maker');
	const add = (manifest?: string): Promise<unknown> => {
		mkdirSync(picked, { recursive: true });
		if (manifest !== undefined) writeFileSync(path.join(picked, 'manifest.json'), manifest);
		jest.mocked(electron.dialog.showOpenDialog).mockResolvedValueOnce({ canceled: false, filePaths: [picked] } as never);
		return call(AppChannels.uploadProvider);
	};
	const copied = (): string[] => (existsSync(providersDir()) ? readdirSync(providersDir()) : []);

	it('is not taken without a valid manifest', async () => {
		await expect(add()).rejects.toThrow();
		await expect(add('{')).rejects.toThrow('not valid JSON');
		await expect(add('{"id":"maker"}')).rejects.toThrow('Invalid provider format');
		jest.mocked(electron.dialog.showOpenDialog).mockResolvedValueOnce({ canceled: true, filePaths: [picked] } as never);
		await expect(call(AppChannels.uploadProvider)).resolves.toBeNull();
		expect(copied()).toEqual([]);
		expect(bus.broadcast).not.toHaveBeenCalled();
	});
});

describe('settings', () => {
	it.each([
		[AppChannels.setZoomFactor, AppChannels.getZoomFactor, AppChannels.zoomFactorChanged, 1.25, 77],
		[AppChannels.setChatTextSize, AppChannels.getChatTextSize, AppChannels.chatTextSizeChanged, 'large', 'huge'],
		[AppChannels.setFont, AppChannels.getFont, AppChannels.fontChanged, APP_FONTS[1], 'comic'],
	])('%s keeps the value, tells the windows and refuses a wrong one', async (set, get, changed, value, wrong) => {
		await call(set, value);
		await expect(call(get)).resolves.toBe(value);
		expect(bus.broadcast).toHaveBeenCalledWith(changed, value);

		bus.broadcast.mockClear();
		await expect(call(set, wrong)).rejects.toThrow();
		await expect(call(get)).resolves.toBe(value);
		expect(bus.broadcast).not.toHaveBeenCalled();
	});

	it('tells every window whether chats show their outline', async () => {
		await call(AppChannels.setChatOutline, true);
		await expect(call(AppChannels.getChatOutline)).resolves.toBe(true);
		await call(AppChannels.setChatOutline, false);
		await expect(call(AppChannels.getChatOutline)).resolves.toBe(false);
		expect(bus.broadcast.mock.calls).toEqual([[AppChannels.chatOutlineChanged, true], [AppChannels.chatOutlineChanged, false]]);
	});

	it('asks macOS for the camera and the microphone and tells how it stands', async () => {
		on('darwin');
		const status = jest.mocked(electron.systemPreferences.getMediaAccessStatus);
		status.mockReturnValue('not-determined');
		await expect(call(AppChannels.getCameraPermission)).resolves.toEqual({ enabled: true, systemStatus: 'not-determined', canRequest: true });
		status.mockReturnValue('denied');
		await expect(call(AppChannels.requestMicrophonePermission)).resolves.toEqual({ enabled: true, systemStatus: 'denied', canRequest: false });
		expect(electron.systemPreferences.askForMediaAccess).toHaveBeenCalledWith('microphone');
		on('linux');
		await expect(call(AppChannels.getMicrophonePermission)).resolves.toMatchObject({ systemStatus: 'unknown', canRequest: false });
	});
});
