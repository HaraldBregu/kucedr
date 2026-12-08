import { createImage } from '../../../../src/main/models/image/image_create';
import { startRealtime, transcribe } from '../../../../src/main/models/adapters/stt/stt_transcribe';
import * as sttFactory from '../../../../src/main/models/adapters/stt/stt_factory';

jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/openai',
			manifest: {
				providerId: 'openai',
				providerName: 'OpenAI',
				models: [
					{
						id: 'gpt-image-2.6-sunburst',
						name: 'GPT Image 2.6 Sunburst',
						type: 'text-to-image-model',
						authentication: 'api-key',
						url: 'https://api.openai.com/v1',
						location: 'remote',
						metadata: {
							protocol: 'images',
							promptAttachments: [{ kind: 'image', mimeTypes: ['image/png'], extensions: ['.png'] }],
						},
					},
				],
			},
			plugin: { id: 'openai', name: 'OpenAI' },
		},
		{
			directory: '/plugins/elevenlabs',
			manifest: {
				providerId: 'elevenlabs',
				providerName: 'ElevenLabs',
				models: [
					{
						id: 'scribe_v2',
						name: 'Scribe v2',
						apiTypes: ['batch'],
						type: 'speech-to-text-model',
						authentication: 'api-key',
						url: 'https://api.elevenlabs.io/v1',
						sampleRate: 16000,
						location: 'remote',
						metadata: { protocol: 'speech-to-text' },
					},
					{
						id: 'scribe_v2_realtime',
						name: 'Scribe v2 Realtime',
						apiTypes: ['stream'],
						realtime: true,
						type: 'speech-to-text-model',
						authentication: 'api-key',
						url: 'https://api.elevenlabs.io/v1',
						sampleRate: 16000,
						location: 'remote',
						metadata: { protocol: 'speech-to-text' },
					},
				],
			},
			plugin: { id: 'elevenlabs', name: 'ElevenLabs' },
		},
	],
}));
jest.mock('../../../../src/main/settings_store', () => ({
	getProvider: () => ({ apiKey: 'test-key' }),
}));
jest.mock('../../../../src/main/models/selection', () => ({
	getProviderId: () => undefined,
	getModelId: () => undefined,
	setSelection: jest.fn(),
	resolveOptions: (_kind: string, _provider: string, _model: string, options: unknown) => options,
}));

it('routes a selected image model and source to its image editing endpoint', async () => {
	const fetcher = jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: [{ b64_json: 'aGVsbG8=' }] })));
	try {
		await expect(createImage({ providerId: 'openai', modelId: 'gpt-image-2.6-sunburst', prompt: 'Edit', source: { base64: 'aGVsbG8=', mimeType: 'image/png' } })).resolves.toMatchObject({ base64: 'aGVsbG8=' });
		expect(String(fetcher.mock.calls[0][0])).toBe('https://api.openai.com/v1/images/edits');
		expect((fetcher.mock.calls[0][1]?.body as FormData).get('model')).toBe('gpt-image-2.6-sunburst');
	} finally { fetcher.mockRestore(); }
});

it('routes the selected transcription model using its own protocol', async () => {
	const fetcher = jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ text: 'hello' })));
	try {
		await expect(transcribe({ providerId: 'elevenlabs', modelId: 'scribe_v2', audio: { data: 'QQ==', mimeType: 'audio/wav', fileName: 'sample.wav', encoding: 'base64' } })).resolves.toMatchObject({ text: 'hello' });
		expect(String(fetcher.mock.calls[0][0])).toBe('https://api.elevenlabs.io/v1/speech-to-text');
		expect((fetcher.mock.calls[0][1]?.body as FormData).get('model_id')).toBe('scribe_v2');
	} finally { fetcher.mockRestore(); }
});

it('passes the selected realtime model metadata and sample rate to its adapter', async () => {
	const start = jest.fn().mockResolvedValue({ appendAudio: jest.fn(), finish: jest.fn(), cancel: jest.fn() });
	const factory = jest.spyOn(sttFactory, 'buildSttAdapter').mockReturnValue({ transcribe: jest.fn(), startRealtime: start });
	try {
		const session = await startRealtime({ providerId: 'elevenlabs', modelId: 'scribe_v2_realtime' }, jest.fn());
		expect(session.sampleRate).toBe(16000);
		expect(factory.mock.calls[0][0].protocol).toBe('speech-to-text');
		expect(start.mock.calls[0][0]).toMatchObject({ modelId: 'scribe_v2_realtime', sampleRate: 16000, metadata: { protocol: 'speech-to-text' } });
	} finally { factory.mockRestore(); }
});
