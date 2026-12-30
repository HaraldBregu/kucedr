import { appPage } from './page';
const registerCommandWithEvent = jest.fn();
const registerQueryWithEvent = jest.fn();
const getModelId = jest.fn();
const getOptions = jest.fn();
const getProviderId = jest.fn();
const setModelId = jest.fn();
const setOptions = jest.fn();
const setProviderId = jest.fn();
const getRealtimeVoiceSetup = jest.fn();
const setRealtimeVoiceSetup = jest.fn();
const cancelRealtime = jest.fn(async () => undefined);
const startRealtime = jest.fn();
const streamText = jest.fn();

jest.mock('../../../../src/main/ipc/core/gateway', () => ({
	registerCommandWithEvent,
	registerQueryWithEvent,
}));
jest.mock('../../../../src/main/models/index', () => ({
	embedding: { createEmbedding: jest.fn() },
	image: { createImage: jest.fn() },
	sound: { createSound: jest.fn(), listSounds: jest.fn(), saveSoundFile: jest.fn() },
	text: { generateText: jest.fn() },
	video: { createVideo: jest.fn(), saveVideoFile: jest.fn() },
	voice: { synthesize: jest.fn() },
}));
jest.mock('../../../../src/main/models/selection', () => ({
	getModelId,
	getOptions,
	getProviderId,
	setModelId,
	setOptions,
	setProviderId,
}));
jest.mock('../../../../src/main/models/adapters/stt', () => ({
	appendRealtimeAudio: jest.fn(),
	cancelRealtime,
	finishRealtime: jest.fn(),
	getSelection: jest.fn(),
	listModels: jest.fn(),
	listProviders: jest.fn(),
	saveSelection: jest.fn(),
	startRealtime,
	transcribe: jest.fn(),
}));
jest.mock('../../../../src/main/models/text/stream', () => ({ streamText }));
jest.mock('../../../../src/main/shared/media', () => ({ saveMedia: jest.fn(async () => '/media/made') }));
jest.mock('../../../../src/main/models/realtime', () => ({
	getRealtimeVoiceSetup,
	setRealtimeVoiceSetup,
}));

import { ModelsIpc } from '../../../../src/main/ipc/models';
import { setMask } from '../../../../src/main/mask/settings';
import { image, sound, video, voice } from '../../../../src/main/models/index';
import { ImageChannels, RealtimeVoiceChannels, SoundChannels, SpeechChannels, SttChannels, TextChannels, VideoChannels } from '../../../../src/shared/ipc_channels_definitions';
import { BrowserWindow } from 'electron';

let event: Record<string, unknown>;
const appHas = jest.fn(() => false);

function command(channel: string): (...args: unknown[]) => unknown {
	const handler = registerCommandWithEvent.mock.calls.find(
		([registered]) => registered === channel
	)?.[1];
	return (...args: unknown[]) => handler(event, ...args);
}

function query(channel: string): (...args: unknown[]) => unknown {
	const handler = registerQueryWithEvent.mock.calls.find(
		([registered]) => registered === channel
	)?.[1];
	return (...args: unknown[]) => handler(event, ...args);
}

beforeEach(() => {
	jest.clearAllMocks();
	appHas.mockReturnValue(false);
	const mainFrame = { ...appPage };
	const sender = { mainFrame };
	event = { sender, senderFrame: mainFrame };
	jest
		.mocked(BrowserWindow.fromWebContents)
		.mockReturnValue({ id: 1, webContents: sender } as never);
	new ModelsIpc().register(
		{ windows: { has: () => true } as never, apps: { has: appHas } as never },
		{} as never
	);
});

it('wires realtime voice selection and options to their distinct model kind', () => {
	getOptions.mockReturnValue({ voice: 'marin' });
	command(RealtimeVoiceChannels.setProviderId)(' openai ');
	command(RealtimeVoiceChannels.setModelId)(' gpt-realtime-2.1 ');
	const result = command(RealtimeVoiceChannels.setOptions)({ voice: 'cedar' });

	expect(setProviderId).toHaveBeenCalledWith('realtimeVoice', 'openai');
	expect(setModelId).toHaveBeenCalledWith('realtimeVoice', 'gpt-realtime-2.1');
	expect(setOptions).toHaveBeenCalledWith('realtimeVoice', { voice: 'cedar' });
	expect(result).toEqual({ voice: 'marin' });
});

it('registers the atomic realtime voice setup API', () => {
	const setup = { options: {}, supportedModels: [] };
	const request = { providerId: 'openai', modelId: 'gpt-realtime', options: {} };
	getRealtimeVoiceSetup.mockReturnValue(setup);
	setRealtimeVoiceSetup.mockReturnValue({ ...setup, ...request });

	expect(query(RealtimeVoiceChannels.getSetup)()).toBe(setup);
	expect(command(RealtimeVoiceChannels.setSetup)(request)).toEqual({ ...setup, ...request });
	expect(setRealtimeVoiceSetup).toHaveBeenCalledWith(request);
});

it('rejects unsafe realtime voice selection inputs in main', () => {
	expect(() => command(RealtimeVoiceChannels.setProviderId)(null)).toThrow(
		'Invalid realtime voice provider id.'
	);
	expect(() => command(RealtimeVoiceChannels.setModelId)([])).toThrow(
		'Invalid realtime voice model id.'
	);
	expect(() => command(RealtimeVoiceChannels.setOptions)('marin')).toThrow(
		'Invalid realtime voice options.'
	);
});

it('allows model operations from registered app renderers', () => {
	appHas.mockReturnValue(true);
	const setup = { options: {}, supportedModels: [] };
	getRealtimeVoiceSetup.mockReturnValue(setup);

	expect(query(RealtimeVoiceChannels.getSetup)()).toBe(setup);
});

it('rejects model operations from unregistered renderers', () => {
	jest.mocked(BrowserWindow.fromWebContents).mockReturnValue(null);

	expect(() => query(RealtimeVoiceChannels.getSetup)()).toThrow(
		'Privileged IPC is unavailable to this renderer.'
	);
});

function caller(id: number) {
	const mainFrame = { ...appPage };
	const listeners = new Map<string, () => void>();
	jest.mocked(BrowserWindow.fromWebContents).mockImplementation((webContents) => ({ id, webContents }) as never);
	const sender = {
		id,
		mainFrame,
		send: jest.fn(),
		isDestroyed: jest.fn(() => false),
		once: jest.fn((name: string, listener: () => void) => listeners.set(name, listener)),
		off: jest.fn((name: string) => listeners.delete(name)),
	};
	return { sender, senderFrame: mainFrame, close: () => listeners.get('destroyed')?.() };
}

it('lets a window stop only the text it asked for itself', async () => {
	const runs: { signal: AbortSignal; say: (text: string) => void; end: () => void }[] = [];
	streamText.mockImplementation((_request, signal, say) => new Promise<void>((end) => runs.push({ signal, say, end })));
	const [one, two] = [caller(1), caller(2)];
	const start = (from: unknown): unknown => {
		event = from as typeof event;
		return command(TextChannels.streamText)('same', { prompt: 'Hello' });
	};
	const first = start(one);
	const second = start(two);
	await expect(start(one)).rejects.toThrow('already exists');

	runs[0].say('Hi');
	expect(one.sender.send).toHaveBeenCalledWith(TextChannels.delta, { id: 'same', delta: 'Hi' });
	expect(two.sender.send).not.toHaveBeenCalled();

	event = two as never;
	command(TextChannels.cancelStream)('same');
	expect(runs.map(({ signal }) => signal.aborted)).toEqual([false, true]);
	runs[1].say('too late');
	expect(two.sender.send).not.toHaveBeenCalled();

	runs.forEach(({ end }) => end());
	await Promise.all([first, second]);
	void start(one);
	expect(runs).toHaveLength(3);
	runs[2].end();
});

it('ends a dictation with the window that started it, and only while it runs', async () => {
	let tell: (event: { type: string }) => void = () => undefined;
	startRealtime.mockImplementation(async (_request, listener) => {
		tell = listener;
		return { id: 'dictation' };
	});
	const window = caller(1);
	event = window as never;
	await command(SttChannels.startRealtime)({});
	window.close();
	expect(cancelRealtime).toHaveBeenCalledWith('dictation');

	cancelRealtime.mockClear();
	await command(SttChannels.startRealtime)({});
	tell({ type: 'closed' });
	window.close();
	expect(cancelRealtime).not.toHaveBeenCalled();
	expect(window.sender.send).toHaveBeenCalledWith(SttChannels.realtimeEvent, { type: 'closed' });
});

it('ends a dictation whose window closed while it was starting', async () => {
	startRealtime.mockResolvedValue({ id: 'dictation' });
	const window = caller(1);
	window.sender.isDestroyed.mockReturnValue(true);
	event = window as never;

	await command(SttChannels.startRealtime)({});
	expect(cancelRealtime).toHaveBeenCalledWith('dictation');
});

it('sends prompts of pictures, sounds and videos with placeholders in place of keys and personal details', async () => {
	setMask({ personal: true, terms: [] });
	const made = [
		[ImageChannels.createImage, jest.mocked(image.createImage), { mimeType: 'image/png', base64: '' }],
		[SoundChannels.createSound, jest.mocked(sound.createSound), {}],
		[VideoChannels.createVideo, jest.mocked(video.createVideo), {}],
	] as const;
	for (const [channel, create, result] of made) {
		create.mockResolvedValue(result as never);
		await command(channel)({ prompt: 'A card for anna@example.com, password: hunter2hunter2', size: '1x1' });
		expect(create).toHaveBeenCalledWith({ prompt: 'A card for [EMAIL_1], password: [SECRET_1]', size: '1x1' });
	}
});

it('names what is hidden in a voice made from a document, and keeps the lines of the text', async () => {
	setMask({ personal: true, terms: [] });
	jest.mocked(voice.synthesize).mockResolvedValue({ mimeType: 'audio/mpeg', audio: '' } as never);
	await command(SpeechChannels.createVoice)({ text: '# Notes\n\n    call anna@example.com\n', voice: 'marin' });
	const [{ text, ...rest }] = jest.mocked(voice.synthesize).mock.calls[0];
	expect(text).toBe('# Notes\n\n    call email 1\n');
	expect(rest).toEqual({ voice: 'marin' });
});
