import { act, render, waitFor } from '@testing-library/react';
import type { Editor } from '@tiptap/react';
import { useEffect, useLayoutEffect, useState, type ReactElement } from 'react';
import { TextEditor } from '@/components/text-editor';
import { openChat } from '../../../src/renderer/src/chat/open';
import { ChatModeContext, type ChatMode } from '../../../src/renderer/src/contexts/chat-mode';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import { useVoiceInput } from '../../../src/renderer/src/pages/home/hooks/useVoiceInput';
import { useVoiceMode } from '../../../src/renderer/src/pages/home/hooks/useVoiceMode';
import type { SttRealtimeEvent } from '../../../src/shared/stt_transcription';
import { flush } from './flush';

jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));
jest.mock('../../../node_modules/@tiptap/markdown/node_modules/marked', () => jest.requireActual('../../../node_modules/@tiptap/markdown/node_modules/marked/lib/marked.umd.js'));
jest.mock('@/lib/providers', () => ({ speechToTextApiTypes: (_provider: string, model: string) => [model], modelsFor: () => [] }));

const tracks: { enabled: boolean; stop: jest.Mock }[] = [];
const recorders: FakeRecorder[] = [];
const events = new Set<(event: SttRealtimeEvent) => void>();
const api = {
	getSelection: jest.fn(),
	transcribe: jest.fn(),
	startRealtime: jest.fn(),
	appendRealtimeAudio: jest.fn(),
	finishRealtime: jest.fn(),
	cancelRealtime: jest.fn(),
	onRealtimeEvent: (listener: (event: SttRealtimeEvent) => void) => (events.add(listener), () => events.delete(listener)),
};
const getUserMedia = jest.fn();
const onSend = jest.fn();

class FakeRecorder {
	static isTypeSupported = (): boolean => true;
	state: RecordingState = 'inactive';
	mimeType = 'audio/webm';
	ondataavailable: ((event: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	constructor() {
		recorders.push(this);
	}
	start(): void {
		this.state = 'recording';
	}
	stop(): void {
		if (this.state === 'inactive') return;
		this.state = 'inactive';
		this.ondataavailable?.({ data: new Blob(['spoken']) });
		this.onstop?.();
	}
}

const node = () => ({ connect: jest.fn(), disconnect: jest.fn(), onaudioprocess: null, fftSize: 0, getByteTimeDomainData: (samples: Uint8Array) => samples.fill(128) });
class FakeAudioContext {
	sampleRate = 24_000;
	destination = {};
	createMediaStreamSource = node;
	createScriptProcessor = node;
	createAnalyser = node;
	resume = async (): Promise<void> => undefined;
	close = async (): Promise<void> => undefined;
}

let speech: ReturnType<typeof useVoiceInput>;
let editor: Editor;
let mode: ChatMode;
let setMode: (mode: ChatMode) => void;

function Prompt({ chat }: { readonly chat: string }): ReactElement {
	const [made, setMade] = useState<Editor | null>(null);
	const [shown, setShown] = useState({ chat, text: readDraft(chat) });
	if (shown.chat !== chat) setShown({ chat, text: readDraft(chat) });
	const voice = useVoiceInput({ voice: useVoiceMode(), editor: made, sessionId: chat, loading: false, onSend });
	useLayoutEffect(() => {
		openChat.id = chat;
		speech = voice;
	});
	useEffect(() => saveDraft(shown.chat, shown.text), [shown]);
	return <TextEditor value={shown.text} onValueChange={(text) => setShown({ chat, text })} onEditorReady={(next) => (setMade(next), (editor = next))} />;
}

function App({ page, chat }: { readonly page: string; readonly chat: string }): ReactElement {
	const [current, set] = useState<ChatMode>('chat');
	useLayoutEffect(() => {
		mode = current;
		setMode = set;
	}, [current]);
	return <ChatModeContext.Provider value={{ mode: current, setMode: set }}>{page && <Prompt key={page} chat={chat} />}</ChatModeContext.Provider>;
}

async function open(kind: 'batch' | 'stream', chat = 'first') {
	api.getSelection.mockResolvedValue({ provider: { id: 'acme' }, model: { id: kind } });
	const view = render(<App page="home" chat={chat} />);
	await waitFor(() => expect(speech.buttonMode).not.toBe('disabled'));
	act(() => void editor.commands.setTextSelection(editor.state.doc.content.size));
	return async (page: string, next = chat): Promise<void> => {
		view.rerender(<App page={page} chat={next} />);
		await flush();
	};
}
const start = async (): Promise<void> => {
	await act(async () => void speech.start());
	await flush();
	expect(tracks.at(-1)?.stop).not.toHaveBeenCalled();
	expect(mode).toBe('voice');
};
const emit = (event: Partial<SttRealtimeEvent> & { type: SttRealtimeEvent['type'] }): Promise<void> =>
	act(async () => [...events].forEach((listener) => listener({ sessionId: 'live', itemId: 'words', contentIndex: 0, ...event } as SttRealtimeEvent)));
const say = (delta: string): Promise<void> => emit({ type: 'delta', delta });
const written = (): string => editor.getText();

beforeEach(() => {
	localStorage.clear();
	tracks.length = recorders.length = 0;
	events.clear();
	for (const mock of [api.getSelection, api.transcribe, api.startRealtime, api.finishRealtime, api.cancelRealtime, getUserMedia, onSend]) mock.mockReset().mockResolvedValue(undefined);
	api.startRealtime.mockResolvedValue({ id: 'live', sampleRate: 24_000 });
	getUserMedia.mockImplementation(async () => {
		const track = { enabled: true, stop: jest.fn() };
		tracks.push(track);
		return { getTracks: () => [track], getAudioTracks: () => [track] };
	});
	const values = {
		models: { transcribe: api },
		app: { getMicrophoneInputId: async () => 'default', getMicrophonePermission: async () => ({ enabled: true, systemStatus: 'granted', canRequest: false }) },
		MediaRecorder: FakeRecorder,
		AudioContext: FakeAudioContext,
		ClipboardEvent: Event,
	};
	for (const [name, value] of Object.entries(values)) Object.defineProperty(window, name, { configurable: true, writable: true, value });
	Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
	Object.defineProperty(Blob.prototype, 'arrayBuffer', { configurable: true, value: async () => new ArrayBuffer(6) });
});

describe('a recording that is written down', () => {
	const transcribing = (): ((text: string) => Promise<void>) => {
		let done: (result: { text: string }) => void;
		api.transcribe.mockReturnValue(new Promise((resolve) => (done = resolve)));
		return async (text) => {
			await act(async () => done({ text }));
			await flush();
		};
	};

	it('goes into the prompt once, also when it is confirmed again meanwhile', async () => {
		saveDraft('first', 'Dear Ada,');
		const answer = transcribing();
		await open('batch');
		await start();
		await act(async () => void speech.confirm());
		await flush();
		await act(async () => void speech.confirm());
		await flush();
		await answer('see you soon');
		expect(api.transcribe).toHaveBeenCalledTimes(1);
		expect(written()).toBe('Dear Ada, see you soon');
		expect(mode).toBe('chat');
	});

	it('is written as well when the microphone is unplugged while it runs', async () => {
		api.transcribe.mockResolvedValue({ text: 'half a sentence' });
		await open('batch');
		await start();
		await act(async () => recorders[0].stop());
		await flush();
		expect(written()).toBe('half a sentence');
		expect(mode).toBe('chat');
		expect(speech.error).toBeNull();
	});

	it('goes to the chat it was spoken in when another is opened meanwhile', async () => {
		saveDraft('first', 'Dear Ada,');
		saveDraft('second', 'Dear Ben,');
		const answer = transcribing();
		const go = await open('batch');
		await start();
		await act(async () => void speech.confirm());
		await flush();
		await go('home', 'second');
		await answer('see you soon');
		expect(written()).toBe('Dear Ben,');
		expect(readDraft('second')).toBe('Dear Ben,');
		expect(readDraft('first')).toBe('Dear Ada,\n\nsee you soon');
	});

	it.each([
		['the same page', 'home'],
		['a page of its own', 'bot'],
	])('is ended and written down for its chat when another is opened on %s while it still runs', async (_name, page) => {
		const answer = transcribing();
		const go = await open('batch');
		await start();
		await go(page, 'second');
		expect(tracks[0].stop).toHaveBeenCalled();
		expect(mode).toBe('chat');
		await answer('see you soon');
		expect(written()).toBe('');
		expect(readDraft('first')).toBe('see you soon');
		expect(readDraft('second')).toBe('');
	});

	it('leaves a dictation alone that was started on the page opened since', async () => {
		const answer = transcribing();
		const go = await open('batch');
		await start();
		await act(async () => void speech.confirm());
		await flush();
		await go('bot', 'second');
		await waitFor(() => expect(speech.buttonMode).toBe('record'));
		await start();
		await answer('from before');
		expect(mode).toBe('voice');
		expect(recorders.at(-1)!.state).toBe('recording');
		expect(written()).toBe('');
		expect(readDraft('first')).toBe('from before');
	});

	it('is not begun once the page was left while the settings were still read', async () => {
		const go = await open('batch');
		await go('');
		api.getSelection.mockResolvedValueOnce(undefined);
		await go('home');
		let read: (selection: unknown) => void;
		api.getSelection.mockReturnValue(new Promise((resolve) => (read = resolve)));
		await act(async () => void speech.start());
		await go('');
		await act(async () => read({ provider: { id: 'acme' }, model: { id: 'batch' } }));
		await flush();
		expect(getUserMedia).not.toHaveBeenCalled();
		expect(mode).toBe('chat');
	});
});

describe('a live dictation', () => {
	it('writes each word as it comes and corrects them in their place', async () => {
		saveDraft('first', 'Dear Ada,');
		await open('stream');
		await start();
		await say('see you');
		await say(' son');
		expect(written()).toBe('Dear Ada, see you son');
		await emit({ type: 'completed', transcript: 'See you soon.' });
		expect(written()).toBe('Dear Ada, See you soon.');
	});

	it.each([
		['the same page', 'home'],
		['a page of its own', 'bot'],
	])('ends when another chat is opened on %s, which gets none of its words', async (_name, page) => {
		saveDraft('second', 'Dear Ben,');
		const go = await open('stream');
		await start();
		await say('see you');
		await go(page, 'second');
		expect(tracks[0].stop).toHaveBeenCalled();
		expect(api.finishRealtime.mock.calls).toEqual([['live']]);
		expect(api.cancelRealtime).not.toHaveBeenCalled();
		expect(mode).toBe('chat');
		await say(' soon');
		await emit({ type: 'closed' });
		expect(written()).toBe('Dear Ben,');
		expect(readDraft('second')).toBe('Dear Ben,');
		expect(readDraft('first')).toBe('see you soon');
	});

	it('is sent with its last words, once', async () => {
		await open('stream');
		await start();
		await say('see you');
		await act(async () => speech.send());
		await flush();
		expect(api.finishRealtime).toHaveBeenCalledWith('live');
		expect(onSend).not.toHaveBeenCalled();
		await say(' soon');
		await emit({ type: 'closed' });
		await flush();
		expect(written()).toBe('see you soon');
		expect(onSend).toHaveBeenCalledTimes(1);
		await act(async () => speech.send());
		expect(onSend).toHaveBeenCalledTimes(2);
	});

	it('is not sent when its last words could not be written', async () => {
		await open('stream');
		await start();
		await say('see you');
		api.finishRealtime.mockRejectedValue(new Error('Offline'));
		await act(async () => speech.send());
		await flush();
		expect(speech.error).toBe('Offline');
		expect(written()).toBe('see you');
		expect(onSend).not.toHaveBeenCalled();
	});

	it('keeps its words when a reply or a shortcut ends it, and throws them away only when cancelled', async () => {
		await open('stream');
		await start();
		await say('see you');
		await act(async () => setMode('chat'));
		await flush();
		expect(tracks[0].stop).toHaveBeenCalled();
		expect(api.cancelRealtime).not.toHaveBeenCalled();
		await emit({ type: 'closed' });
		expect(written()).toBe('see you');
		await start();
		await say('never mind');
		await act(async () => void speech.cancel());
		await flush();
		expect(written()).toBe('see you');
		expect(api.cancelRealtime).toHaveBeenCalledWith('live');
	});

	it('turns the microphone off also after the service reported an error and listened on', async () => {
		await open('stream');
		await start();
		await emit({ type: 'error', message: 'Too fast' });
		expect(speech.error).toBe('Too fast');
		expect(tracks[0].stop).not.toHaveBeenCalled();
		await act(async () => setMode('chat'));
		await flush();
		expect(tracks[0].stop).toHaveBeenCalled();
	});

	it('is given up with the reason, its words kept, when the service stays silent after it was confirmed', async () => {
		await open('stream');
		await start();
		await say('see you');
		jest.useFakeTimers();
		try {
			await act(async () => void speech.confirm());
			expect(speech.busy).toBe(true);
			await act(async () => jest.advanceTimersByTimeAsync(29_000));
			await say(' soon');
			await act(async () => jest.advanceTimersByTimeAsync(29_000));
			expect(speech.busy).toBe(true);
			await act(async () => jest.advanceTimersByTimeAsync(2_000));
			expect(speech.busy).toBe(false);
			expect(speech.error).toBeTruthy();
			expect(api.cancelRealtime).toHaveBeenCalledWith('live');
			expect(written()).toBe('see you soon');
		} finally {
			jest.useRealTimers();
		}
	});
});
