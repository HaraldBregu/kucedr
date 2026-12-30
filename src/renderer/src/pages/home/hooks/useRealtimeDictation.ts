import i18next from 'i18next';
import { getMicrophoneConstraints } from '@/lib/microphone/constraints';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SttRealtimeEvent } from '@shared/stt_transcription';
import { dictationLanguage } from './language';
import {
	AUDIO_BUFFER_SIZE,
	CLOCK_INTERVAL_MS,
	ensureAppMicrophoneAccess,
	pcm16ToBase64,
	resampleToPcm16,
	stopStream,
} from './audio';

const FINISH_SILENCE_MS = 30_000;

export type RealtimeDictationStatus =
	| 'idle'
	| 'checking-permission'
	| 'connecting'
	| 'recording'
	| 'finishing'
	| 'error';


function canCaptureAudio(): boolean {
	return Boolean(
		navigator.mediaDevices &&
			typeof navigator.mediaDevices.getUserMedia === 'function' &&
			typeof AudioContext !== 'undefined'
	);
}

function dictationErrorMessage(error: unknown): string {
	if (error instanceof DOMException) {
		if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
			return i18next.t('voice.errors.blocked', 'Microphone access is blocked. Allow microphone access and try again.');
		}
		if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
			return i18next.t('voice.errors.missing', 'No microphone was found.');
		}
	}

	if (error instanceof Error && error.message.trim().length > 0) {
		return error.message;
	}

	return i18next.t('voice.errors.dictation', 'Live dictation failed.');
}




function preferredLanguage(): string | undefined {
	const language = (dictationLanguage() ?? navigator.language)?.trim();
	if (!language) return undefined;
	return language.slice(0, 2).toLowerCase();
}

export function useRealtimeDictation({
	onTranscript,
	onClosed,
}: {
	readonly onTranscript: (transcript: string) => void;
	readonly onClosed: () => void;
}) {
	const [status, setStatus] = useState<RealtimeDictationStatus>('idle');
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [elapsedMs, setElapsedMs] = useState(0);
	const [isMuted, setIsMuted] = useState(false);
	const [stream, setStream] = useState<MediaStream | null>(null);

	const onTranscriptRef = useRef(onTranscript);
	const onClosedRef = useRef(onClosed);
	const sessionIdRef = useRef<string | null>(null);
	const startRunRef = useRef(0);
	const itemOrderRef = useRef<string[]>([]);
	const itemTextRef = useRef<Map<string, string>>(new Map());
	const streamRef = useRef<MediaStream | null>(null);
	const audioContextRef = useRef<AudioContext | null>(null);
	const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
	const processorRef = useRef<ScriptProcessorNode | null>(null);
	const clockRef = useRef<number | null>(null);
	const startedAtMsRef = useRef(0);
	const mutedRef = useRef(false);
	const heardAtMsRef = useRef(0);
	const offRef = useRef<() => void>(undefined);

	useEffect(() => {
		onTranscriptRef.current = onTranscript;
	}, [onTranscript]);

	useEffect(() => {
		onClosedRef.current = onClosed;
	}, [onClosed]);

	const stopClock = useCallback((): void => {
		if (clockRef.current === null) return;
		window.clearInterval(clockRef.current);
		clockRef.current = null;
	}, []);

	const startClock = useCallback((): void => {
		stopClock();
		startedAtMsRef.current = Date.now();
		clockRef.current = window.setInterval(() => {
			setElapsedMs(Date.now() - startedAtMsRef.current);
		}, CLOCK_INTERVAL_MS);
	}, [stopClock]);

	const stopAudio = useCallback((): void => {
		processorRef.current?.disconnect();
		sourceRef.current?.disconnect();
		void audioContextRef.current?.close().catch(() => undefined);
		stopStream(streamRef.current);
		processorRef.current = null;
		sourceRef.current = null;
		audioContextRef.current = null;
		streamRef.current = null;
		setStream(null);
	}, []);

	const resetTranscript = useCallback((): void => {
		itemOrderRef.current = [];
		itemTextRef.current = new Map();
	}, []);

	const applyTranscript = useCallback((): void => {
		onTranscriptRef.current(
			itemOrderRef.current
				.map((itemId) => itemTextRef.current.get(itemId)?.trim() ?? '')
				.filter(Boolean)
				.join(' ')
		);
	}, []);

	const ensureItem = useCallback((itemId: string): void => {
		if (itemTextRef.current.has(itemId)) return;
		itemTextRef.current.set(itemId, '');
		itemOrderRef.current.push(itemId);
	}, []);

	useEffect(() => {
		const api = window.models.transcribe;
		if (!api) return;

		const off = api.onRealtimeEvent((event: SttRealtimeEvent) => {
			if (event.sessionId && event.sessionId !== sessionIdRef.current) return;
			heardAtMsRef.current = Date.now();

			if (event.type === 'committed') {
				ensureItem(event.itemId);
				return;
			}

			if (event.type === 'delta') {
				ensureItem(event.itemId);
				itemTextRef.current.set(
					event.itemId,
					`${itemTextRef.current.get(event.itemId) ?? ''}${event.delta}`
				);
				applyTranscript();
				return;
			}

			if (event.type === 'completed') {
				ensureItem(event.itemId);
				itemTextRef.current.set(event.itemId, event.transcript);
				applyTranscript();
				return;
			}

			if (event.type === 'error') {
				setErrorMessage(event.message);
				setStatus('error');
				return;
			}

			if (event.type === 'closed') {
				startRunRef.current += 1;
				sessionIdRef.current = null;
				stopClock();
				stopAudio();
				setIsMuted(false);
				mutedRef.current = false;
				setElapsedMs(0);
				setStatus((current) => (current === 'error' ? current : 'idle'));
				onClosedRef.current();
			}
		});
		// After the page was left, the last words still come until the session ends.
		return () => {
			if (sessionIdRef.current) offRef.current = off;
			else off();
		};
	}, [applyTranscript, ensureItem, stopAudio, stopClock]);

	const setMuted = useCallback((nextMuted: boolean): void => {
		mutedRef.current = nextMuted;
		setIsMuted(nextMuted);
		streamRef.current?.getAudioTracks().forEach((track) => {
			track.enabled = !nextMuted;
		});
	}, []);

	const start = useCallback(async (model?: { providerId: string; modelId: string }): Promise<boolean> => {
		if (status === 'recording' || status === 'connecting') return true;
		if (!canCaptureAudio()) {
			setStatus('error');
			setErrorMessage(i18next.t('voice.errors.dictationUnsupported', 'Live dictation is not supported in this environment.'));
			return false;
		}

		const runId = startRunRef.current + 1;
		startRunRef.current = runId;
		setStatus('checking-permission');
		setErrorMessage(null);
		setElapsedMs(0);
		sessionIdRef.current = null;
		resetTranscript();

		try {
			const transcriptionApi = window.models.transcribe;
			if (!transcriptionApi) {
				throw new Error(i18next.t('voice.errors.transcriptionUnavailable', 'Speech-to-text API is unavailable.'));
			}
			await ensureAppMicrophoneAccess();

			const mediaStream = await navigator.mediaDevices.getUserMedia({
				audio: await getMicrophoneConstraints({
					echoCancellation: true,
					noiseSuppression: true,
					channelCount: 1,
				}),
			});
			if (startRunRef.current !== runId) {
				stopStream(mediaStream);
				return true;
			}
			streamRef.current = mediaStream;

			setStatus('connecting');
			const session = await transcriptionApi.startRealtime({
				language: preferredLanguage(),
				...model,
			});
			if (startRunRef.current !== runId) {
				await transcriptionApi.cancelRealtime(session.id).catch(() => undefined);
				return true;
			}
			sessionIdRef.current = session.id;

			const audioContext = new AudioContext({ sampleRate: session.sampleRate });
			const source = audioContext.createMediaStreamSource(mediaStream);
			const processor = audioContext.createScriptProcessor(AUDIO_BUFFER_SIZE, 1, 1);

			processor.onaudioprocess = (event): void => {
				const sessionId = sessionIdRef.current;
				if (!sessionId || mutedRef.current) return;
				const input = event.inputBuffer.getChannelData(0);
				const pcm = resampleToPcm16(input, audioContext.sampleRate, session.sampleRate);
				if (pcm.length === 0) return;
				void transcriptionApi.appendRealtimeAudio(sessionId, pcm16ToBase64(pcm));
			};

			source.connect(processor);
			processor.connect(audioContext.destination);
			audioContextRef.current = audioContext;
			sourceRef.current = source;
			processorRef.current = processor;
			await audioContext.resume();
			if (startRunRef.current !== runId) return true;

			setStream(mediaStream);
			setMuted(false);
			setStatus('recording');
			startClock();
			return true;
		} catch (error) {
			if (startRunRef.current !== runId) return true;
			if (sessionIdRef.current) {
				await window.models.transcribe?.cancelRealtime(sessionIdRef.current).catch(() => undefined);
				sessionIdRef.current = null;
			}
			stopClock();
			stopAudio();
			setStatus('error');
			setErrorMessage(dictationErrorMessage(error));
			return false;
		}
	}, [resetTranscript, setMuted, startClock, status, stopAudio, stopClock]);

	const cancel = useCallback(async (): Promise<void> => {
		startRunRef.current += 1;
		const sessionId = sessionIdRef.current;
		sessionIdRef.current = null;
		stopClock();
		stopAudio();
		onTranscriptRef.current('');
		setIsMuted(false);
		mutedRef.current = false;
		setElapsedMs(0);
		setStatus('idle');
		if (sessionId) await window.models.transcribe?.cancelRealtime(sessionId).catch(() => undefined);
	}, [stopAudio, stopClock]);

	const finish = useCallback(async (): Promise<void> => {
		startRunRef.current += 1;
		const sessionId = sessionIdRef.current;
		stopClock();
		stopAudio();
		setIsMuted(false);
		mutedRef.current = false;
		setElapsedMs(0);
		if (!sessionId) {
			setStatus('idle');
			return;
		}

		setStatus('finishing');
		heardAtMsRef.current = Date.now();
		const timer = window.setInterval(() => {
			if (sessionIdRef.current === sessionId) {
				if (Date.now() - heardAtMsRef.current < FINISH_SILENCE_MS) return;
				sessionIdRef.current = null;
				setStatus('error');
				setErrorMessage((current) => current ?? i18next.t('voice.errors.dictationUnanswered', 'The speech service did not answer. The text it wrote so far is kept.'));
				void window.models.transcribe?.cancelRealtime(sessionId).catch(() => undefined);
			}
			window.clearInterval(timer);
			offRef.current?.();
		}, 1000);
		try {
			await window.models.transcribe?.finishRealtime(sessionId);
		} catch (error) {
			sessionIdRef.current = null;
			setStatus('error');
			setErrorMessage(dictationErrorMessage(error));
		}
	}, [stopAudio, stopClock]);

	useEffect(() => {
		return () => {
			startRunRef.current += 1;
			if (streamRef.current) void finish();
		};
	}, [finish]);

	return {
		cancel,
		elapsedMs,
		errorMessage,
		finish,
		isMuted,
		isSupported: canCaptureAudio(),
		setMuted,
		start,
		status,
		stream,
	};
}
