jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));
jest.mock('../../../src/renderer/src/lib/providers', () => ({
	...jest.requireActual<object>('../../../src/renderer/src/lib/providers'),
	speechToTextApiTypes: () => ['stream'],
}));

import { useState, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { ChatModeContext, type ChatMode } from '../../../src/renderer/src/contexts/chat-mode';
import { useVoiceInput } from '../../../src/renderer/src/pages/home/hooks/useVoiceInput';
import { useVoiceMode } from '../../../src/renderer/src/pages/home/hooks/useVoiceMode';
import type { SttRealtimeEvent } from '../../../src/shared/stt_transcription';

const track = { stop: jest.fn(), enabled: true };
const stream = { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream;
const model = { providerId: 'acme', modelId: 'live' };
let hear: (event: SttRealtimeEvent) => void;
let editor: Editor;

class LoudAudio {
	destination = {};
	sampleRate = 16_000;
	private readonly node = { connect: jest.fn(), disconnect: jest.fn(), getByteTimeDomainData: (samples: Uint8Array) => samples.fill(255) };
	createMediaStreamSource = () => this.node;
	createScriptProcessor = () => this.node;
	createAnalyser = () => this.node;
	resume = async (): Promise<void> => undefined;
	close = async (): Promise<void> => undefined;
}

function Chat({ children }: { readonly children: ReactNode }) {
	const [mode, setMode] = useState<ChatMode>('chat');
	return <ChatModeContext.Provider value={{ mode, setMode }}>{children}</ChatModeContext.Provider>;
}

beforeEach(() => {
	Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => stream } });
	Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: LoudAudio });
	window.app = {
		getMicrophoneInputId: async () => 'default',
		getMicrophonePermission: async () => ({ enabled: true, systemStatus: 'granted', canRequest: false }),
	} as unknown as Window['app'];
	window.models = {
		transcribe: {
			onRealtimeEvent: (listener: (event: SttRealtimeEvent) => void) => {
				hear = listener;
				return () => undefined;
			},
			startRealtime: async () => ({ id: 'session', sampleRate: 16_000 }),
			appendRealtimeAudio: async () => undefined,
			finishRealtime: async () => undefined,
			cancelRealtime: async () => undefined,
		},
	} as unknown as Window['models'];
	editor = new Editor({ extensions: [StarterKit], content: '' });
});
afterEach(() => {
	editor.destroy();
	Reflect.deleteProperty(globalThis, 'AudioContext');
	Reflect.deleteProperty(navigator, 'mediaDevices');
});

it('goes back to the prompt with the words so far and the reason when the service ends live dictation', async () => {
	const { result } = renderHook(
		() => {
			const voice = useVoiceMode();
			return { voice, input: useVoiceInput({ voice, editor, sessionId: 'chat', loading: false, onSend: jest.fn(), model }) };
		},
		{ wrapper: Chat }
	);
	await waitFor(() => expect(result.current.input.buttonMode).toBe('dictate'));
	await act(async () => result.current.input.start());
	expect(result.current.voice).toMatchObject({ mode: 'voice', voiceMode: 'dictation' });
	expect(result.current.input.stream).toBe(stream);

	act(() => {
		hear({ type: 'delta', sessionId: 'session', itemId: 'one', contentIndex: 0, delta: 'hello there' });
		hear({ type: 'error', sessionId: 'session', message: 'Acme voice connection closed (out of credit).' });
		hear({ type: 'closed', sessionId: 'session' });
	});

	expect(result.current.voice).toMatchObject({ mode: 'chat', voiceMode: null, activeDictationMode: null });
	expect(result.current.input).toMatchObject({ stream: null, busy: false, error: 'Acme voice connection closed (out of credit).' });
	expect(track.stop).toHaveBeenCalled();
	expect(editor.getText()).toBe('hello there');
});
