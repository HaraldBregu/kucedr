const invoke = jest.fn();
const send = jest.fn();
const sendSync = send;
const on = jest.fn();
const removeListener = jest.fn();

jest.mock('electron', () => ({
	ipcRenderer: { invoke, send, sendSync, on, removeListener },
	webFrame: { getZoomFactor: () => 1, setZoomFactor: jest.fn() },
	webUtils: { getPathForFile: jest.fn() },
}));
process.getSystemVersion = () => '15.0';

import * as definitions from '../../../../src/shared/ipc_channels_definitions';
import { channelKeys, preloadMethods } from './methods';

const OTHER_CHANNEL = [
	'agent.getLastMessages',
	'agent.getSessionSnapshot',
	'coding.deleteActivity',
	'coding.respondActivity',
	'coding.resumeActivity',
	'coding.sendActivity',
	'coding.stopActivity',
	'drive.connect',
	'provider.getModelProviders',
	'win.clickNavigationBarButton',
	'win.onNavigationBarButtonClick',
	'win.setNavigationBarOptions',
	'win.setNavigationBarSidebarWidth',
];
const OTHER_ARGUMENTS = ['agent.listSessions', 'agent.send', 'browserPane.view', 'coding.connect', 'coding.respondActivity', 'models.text.streamText'];
const CHECKED_BEFORE_SENDING = [
	'agent.archiveWorkspaceEntry',
	'agent.editUserMessage',
	'agent.followUp',
	'agent.importWorkspaceAsset',
	'agent.rateMessage',
	'coding.saveSettings',
	'models.embedding.createEmbedding',
	'models.image.createImage',
	'models.image.setOptions',
	'models.realtimeVoice.setOptions',
	'models.realtimeVoice.setSetup',
	'models.realtimeVoice.startSession',
	'models.sound.createSound',
	'models.sound.setOptions',
	'models.text.generateText',
	'models.transcribe.startRealtime',
	'models.transcribe.transcribe',
	'models.video.createVideo',
	'models.video.setOptions',
	'models.voice.createVoice',
	'models.voice.setOptions',
];
const NO_CHANNEL = ['app.getPathForFile', 'provider.getDatabaseProviders', 'win.zoom'];

const keys = channelKeys(definitions);
const methods = preloadMethods().filter(([name]) => !name.startsWith('coder.'));
const words = ['one', 'two', 'three', 'four', 'five'];
const called = (method: (...args: unknown[]) => unknown): boolean => {
	try {
		void Promise.resolve(method(...words.slice(0, method.length))).catch(() => undefined);
		return true;
	} catch {
		return false;
	}
};

beforeEach(() => invoke.mockResolvedValue({ success: true, data: undefined }));

it('asks on the channel of the same name', () => {
	const wrong: string[] = [];
	for (const [name, method] of methods) {
		jest.clearAllMocks();
		if (!called(method)) continue;
		const own = name.split('.').at(-1)?.toLowerCase();
		const channels = [invoke, send, on].flatMap((mock) => mock.mock.calls.map(([channel]) => keys.get(channel as string)?.toLowerCase()));
		if (channels.length > 0 && !channels.some((channel) => own === channel || own === `on${channel}`)) wrong.push(name);
	}
	expect(methods.length).toBeGreaterThan(500);
	expect(wrong.sort()).toEqual(OTHER_CHANNEL);
});

it('passes on every argument in its place', () => {
	const wrong: string[] = [];
	for (const [name, method] of methods) {
		jest.clearAllMocks();
		if (!called(method)) continue;
		const [, ...args] = [...invoke.mock.calls, ...send.mock.calls][0] ?? [];
		if (args.length === 0 && on.mock.calls.length > 0 && invoke.mock.calls.length === 0) continue;
		if (invoke.mock.calls.length + send.mock.calls.length === 0) continue;
		if (JSON.stringify(args) !== JSON.stringify(words.slice(0, method.length))) wrong.push(name);
	}
	expect(wrong.sort()).toEqual(OTHER_ARGUMENTS);
});

it('reaches the main process with every other method, or refuses the input first', () => {
	const refused: string[] = [];
	const silent: string[] = [];
	for (const [name, method] of methods) {
		jest.clearAllMocks();
		if (!called(method)) refused.push(name);
		else if (invoke.mock.calls.length + send.mock.calls.length + on.mock.calls.length === 0) silent.push(name);
	}
	expect({ refused: refused.sort(), silent: silent.sort() }).toEqual({ refused: CHECKED_BEFORE_SENDING, silent: NO_CHANNEL });
});

it('hands over only the data of an event and stops when asked to', () => {
	for (const [name, method] of methods) {
		if (!/\.on[A-Z]/.test(name)) continue;
		jest.clearAllMocks();
		const heard = jest.fn();
		const stop = method(heard) as () => void;
		expect([name, on.mock.calls.length]).toEqual([name, 1]);
		const [channel, listener] = on.mock.calls[0] as [string, (...args: unknown[]) => void];
		listener({ sender: 'ipc' }, { id: 1 });
		expect(JSON.stringify(heard.mock.calls)).not.toContain('ipc');
		stop();
		expect(removeListener.mock.calls).toEqual([[channel, listener]]);
	}
});

it('gives back the answer and turns a refusal into an error', async () => {
	const { app } = jest.requireActual<typeof import('../../../../src/preload/app')>('../../../../src/preload/app');
	invoke.mockResolvedValueOnce({ success: true, data: 'sepia' });
	await expect(app.getTheme()).resolves.toBe('sepia');
	invoke.mockResolvedValueOnce({ success: false, error: { code: 'Error', message: 'Not now.' } });
	await expect(app.getTheme()).rejects.toThrow('Not now.');
});
