import { BrowserWindow, desktopCapturer, systemPreferences } from 'electron';
import { captureSource } from '../../../../../src/main/agent/tools/system/capture';
import { askForRecording } from '../../../../../src/main/agent/tools/system/consent';
import { mainWindows } from '../../../../../src/main/mains';
import { boundWorkspaces } from '../../../../../src/main/workspaces/bound';

const { platform } = process;
const on = (name: string): void => void Object.defineProperty(process, 'platform', { value: name });
const own = { id: 'window:7:0', name: 'Notes' };
const screen = { id: 'screen:1', name: 'Display' };
const other = { id: 'window:8:0', name: '' };
const bots = { id: 'window:9:0', name: 'Bots' };
const shown = (id: string, main: boolean): unknown => {
	const window = { webContents: { id: 1 }, getMediaSourceId: () => id };
	if (main) mainWindows.add(window as never);
	return window;
};
const saved = { ...process.env };

beforeEach(() => {
	on('darwin');
	jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([shown(bots.id, false), shown('window:7:1', true)] as never);
	jest.mocked(desktopCapturer.getSources).mockResolvedValue([screen, bots, other, own] as never);
	jest.mocked(systemPreferences.askForMediaAccess).mockResolvedValue(true);
});

afterEach(() => {
	jest.restoreAllMocks();
	boundWorkspaces.clear();
	process.env = { ...saved };
	Object.defineProperty(process, 'platform', { value: platform });
});

it('records the window of the app itself, not another one', async () => {
	await expect(captureSource('application', undefined)).resolves.toBe(own.id);
	await expect(captureSource('full_screen', undefined)).resolves.toBe(screen.id);
	await expect(captureSource(undefined, other.id)).resolves.toBe(other.id);
});

it('lets the user choose when nothing was named', async () => {
	await expect(captureSource(undefined, undefined)).resolves.toEqual({
		status: 'selection_required',
		sources: [
			{ id: screen.id, name: 'Display', type: 'screen' },
			{ id: bots.id, name: 'Bots', type: 'window' },
			{ id: other.id, name: 'Untitled source', type: 'window' },
			{ id: own.id, name: 'Notes', type: 'window' },
		],
	});
});

it('does not record the window of another workspace', async () => {
	boundWorkspaces.set(1, 'work');
	await expect(captureSource('workspace', undefined)).rejects.toThrow('No window shows this workspace');
	expect(desktopCapturer.getSources).not.toHaveBeenCalled();
});

it('does not take the Bots window for the one of the app', async () => {
	jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([shown(bots.id, false)] as never);
	await expect(captureSource('workspace', undefined)).rejects.toThrow('No window shows this workspace');
});

it('records nothing else when the chosen source is gone', async () => {
	await expect(captureSource(undefined, 'window:99')).rejects.toThrow('no longer available');
	jest.mocked(desktopCapturer.getSources).mockResolvedValue([screen, { id: 'window:5:0', name: 'Kucedr - Mozilla Firefox' }, bots] as never);
	await expect(captureSource('application', undefined)).rejects.toThrow('No application source is available');
});

it('says where to allow screen recording on macOS', async () => {
	jest.mocked(desktopCapturer.getSources).mockRejectedValue(new Error('denied'));
	await expect(captureSource('full_screen', undefined)).rejects.toThrow('Settings > Permissions');
	on('linux');
	await expect(captureSource('full_screen', undefined)).rejects.toThrow('denied');
});

it('takes what the user picked in the dialog of a Wayland desktop', async () => {
	on('linux');
	Object.assign(process.env, { WAYLAND_DISPLAY: 'wayland-0', XDG_SESSION_TYPE: 'wayland' });
	jest.mocked(desktopCapturer.getSources).mockResolvedValue([other] as never);
	await expect(captureSource('full_screen', undefined)).resolves.toBe(other.id);
	expect(desktopCapturer.getSources).toHaveBeenCalledWith({ types: ['screen'] });
});

it('stops before a recording the system does not allow', async () => {
	const deny = (kind: string): void => void jest.mocked(systemPreferences.askForMediaAccess).mockImplementation(async (asked) => asked !== kind);
	deny('camera');
	await expect(askForRecording('camera')).rejects.toThrow('macOS blocks the camera');
	deny('microphone');
	await expect(askForRecording('microphone')).rejects.toThrow('macOS blocks the microphone');
	await expect(askForRecording('camera')).resolves.toBeUndefined();
	await expect(askForRecording('screen')).resolves.toBeUndefined();

	on('win32');
	jest.mocked(systemPreferences.getMediaAccessStatus).mockReturnValue('denied');
	await expect(askForRecording('microphone')).rejects.toThrow('Windows blocks the microphone');
	await expect(askForRecording('screen')).resolves.toBeUndefined();
	jest.mocked(systemPreferences.getMediaAccessStatus).mockReturnValue('granted');
	await expect(askForRecording('microphone')).resolves.toBeUndefined();
});
