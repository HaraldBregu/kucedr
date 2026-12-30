const invoke = jest.fn();
const on = jest.fn();
const removeListener = jest.fn();

jest.mock('electron', () => ({
	ipcRenderer: { invoke, on, removeListener },
}));

import { models } from '../../../../src/preload/models';
import {
	EmbeddingChannels,
	ImageChannels,
	RealtimeVoiceChannels,
	SoundChannels,
	SttChannels,
	TextChannels,
	VideoChannels,
} from '../../../../src/shared/ipc_channels_definitions';

beforeEach(() => {
	jest.clearAllMocks();
	invoke.mockResolvedValue({ success: true, data: undefined });
});

it('normalizes realtime voice session requests before invoking main', async () => {
	await models.realtimeVoice.startSession({ chatSessionId: ' session-1 ' });

	expect(invoke).toHaveBeenCalledWith(RealtimeVoiceChannels.startSession, {
		chatSessionId: 'session-1',
	});
	expect(() => models.realtimeVoice.startSession({ chatSessionId: ' ' })).toThrow(
		'Invalid realtime voice chat session id.'
	);
});

it('rejects invalid realtime voice audio and selection values', () => {
	expect(() => models.realtimeVoice.appendAudio('', 'YWJj')).toThrow(
		'Invalid realtime voice session id.'
	);
	expect(() => models.realtimeVoice.appendAudio('session-1', 'not base64')).toThrow(
		'Invalid realtime voice audio chunk.'
	);
	expect(() => models.realtimeVoice.setProviderId(' ')).toThrow(
		'Invalid realtime voice provider id.'
	);
	expect(() => models.realtimeVoice.setModelId(' ')).toThrow('Invalid realtime voice model id.');
});

it('normalizes and validates atomic realtime voice setup requests', async () => {
	await models.realtimeVoice.setSetup({
		providerId: ' openai ',
		modelId: ' gpt-realtime ',
		options: { voice: 'marin' },
	});

	expect(invoke).toHaveBeenCalledWith(RealtimeVoiceChannels.setSetup, {
		providerId: 'openai',
		modelId: 'gpt-realtime',
		options: { voice: 'marin' },
	});
	expect(() =>
		models.realtimeVoice.setSetup({
			providerId: 'openai',
			modelId: 'gpt-realtime',
			options: null,
		} as never)
	).toThrow('Invalid model options.');
});

it('subscribes and unsubscribes realtime voice session events', () => {
	const callback = jest.fn();
	const unsubscribe = models.realtimeVoice.onSessionEvent(callback);

	expect(on).toHaveBeenCalledWith(RealtimeVoiceChannels.sessionEvent, expect.any(Function));
	unsubscribe();
	expect(removeListener).toHaveBeenCalledWith(
		RealtimeVoiceChannels.sessionEvent,
		expect.any(Function)
	);
});

it.each([
	['image', models.image.createImage, ImageChannels.createImage],
	['sound', models.sound.createSound, SoundChannels.createSound],
	['video', models.video.createVideo, VideoChannels.createVideo],
] as const)('asks for a new %s with the picked model and options', async (_kind, create, channel) => {
	await create({ prompt: ' a red fox ', providerId: ' google ', modelId: ' m1 ', options: { seconds: 4 } });
	expect(invoke).toHaveBeenLastCalledWith(channel, { prompt: 'a red fox', providerId: 'google', modelId: 'm1', options: { seconds: 4 } });

	await create({ prompt: 'a red fox', providerId: ' ', modelId: '' });
	expect(invoke).toHaveBeenLastCalledWith(channel, { prompt: 'a red fox' });

	invoke.mockClear();
	expect(() => create({ prompt: ' ' })).toThrow('prompt');
	expect(() => create({ prompt: 'a', options: [] as never })).toThrow('Invalid model options.');
	expect(invoke).not.toHaveBeenCalled();
});

it('asks for text with its limits', async () => {
	await models.text.generateText({ prompt: ' hi ', providerId: 'openai', modelId: 'm1', maxTokens: 20, effort: 'low' });
	expect(invoke).toHaveBeenLastCalledWith(TextChannels.generateText, { prompt: 'hi', providerId: 'openai', modelId: 'm1', maxTokens: 20, effort: 'low' });
	for (const maxTokens of [0, -1, 1.5]) expect(() => models.text.generateText({ prompt: 'hi', maxTokens })).toThrow('Invalid text max tokens.');
});

it('hears only its own streamed text and stops listening when the reply ends or fails', async () => {
	const heard: string[] = [];
	invoke.mockImplementationOnce(async () => {
		const listener = on.mock.calls[0][1];
		listener({}, { id: 'other', delta: 'no' });
		listener({}, { id: 'mine', delta: 'yes' });
		return { success: true, data: 'yes' };
	});
	await expect(models.text.streamText('mine', { prompt: 'hi' }, (delta) => void heard.push(delta))).resolves.toBe('yes');
	expect(heard).toEqual(['yes']);
	expect(removeListener).toHaveBeenCalledWith(TextChannels.delta, on.mock.calls[0][1]);

	removeListener.mockClear();
	invoke.mockResolvedValueOnce({ success: false, error: { code: 'Error', message: 'No key.' } });
	await expect(models.text.streamText('mine', { prompt: 'hi' }, () => undefined)).rejects.toThrow('No key.');
	expect(removeListener).toHaveBeenCalledTimes(1);
});

it('leaves blank texts out of an embedding', async () => {
	await models.embedding.createEmbedding({ texts: [' one ', ' ', 'two'], inputType: 'query' });
	expect(invoke).toHaveBeenLastCalledWith(EmbeddingChannels.createEmbedding, { texts: ['one', 'two'], inputType: 'query' });
	expect(() => models.embedding.createEmbedding({ texts: [' '] })).toThrow('Invalid embedding input.');
});

it('saves a speech-to-text model for one mode and needs both names', async () => {
	await models.transcribe.saveSelection(' deepgram ', ' nova-3 ', 'realtime');
	expect(invoke).toHaveBeenLastCalledWith(SttChannels.saveSelection, 'deepgram', 'nova-3', 'realtime');
	expect(() => models.transcribe.saveSelection('deepgram', ' ', 'realtime')).toThrow('Invalid speech-to-text model id.');
	expect(() => models.transcribe.appendRealtimeAudio(' ', 'YWJj' as never)).toThrow('Invalid speech-to-text realtime session id.');
});
