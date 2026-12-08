import fs from 'node:fs';
import path from 'node:path';
import {
	buildRealtimeVoiceAdapter,
	FlatRealtimeVoiceAdapter,
	LiveVoiceAdapter,
	RealtimeSessionVoiceAdapter,
	realtimeVoiceProtocol,
} from '../../../../src/main/models/adapters/realtime_voice';

const provider = { id: 'openai', name: 'OpenAI', apiKey: 'key' };
const model = (protocol?: string) =>
	({ id: 'model', name: 'Model', metadata: protocol ? { protocol } : undefined }) as never;

describe('realtime voice adapter factory', () => {
	it('enables tools for every protocol except live', () => {
		expect(realtimeVoiceProtocol(model('realtime'), 'OpenAI').tools).toBe(true);
		expect(realtimeVoiceProtocol(model('realtime-flat'), 'xAI').tools).toBe(true);
		expect(realtimeVoiceProtocol(model('agent'), 'Deepgram').tools).toBe(true);
		expect(realtimeVoiceProtocol(model('live'), 'OpenAI').tools).toBe(false);
	});

	it('builds the adapter declared by the model protocol and rejects unknown protocols', () => {
		expect(buildRealtimeVoiceAdapter(provider, model('realtime'))).toBeInstanceOf(
			RealtimeSessionVoiceAdapter
		);
		expect(buildRealtimeVoiceAdapter(provider, model('realtime-flat'))).toBeInstanceOf(
			FlatRealtimeVoiceAdapter
		);
		expect(buildRealtimeVoiceAdapter(provider, model('live'))).toBeInstanceOf(LiveVoiceAdapter);
		expect(() => buildRealtimeVoiceAdapter(provider, model('unknown'))).toThrow(
			'declares no supported protocol'
		);
		expect(() => buildRealtimeVoiceAdapter(provider, model())).toThrow(
			'declares no supported protocol'
		);
	});
});
