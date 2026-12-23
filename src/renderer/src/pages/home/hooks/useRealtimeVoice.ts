import i18next from 'i18next';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { modelsFor } from '@/lib/providers';
import { HomeAgentContext } from '../context/context';
import type { PendingToolPermission } from '../context/state';
import {
	REALTIME_VOICE_MAX_AUDIO_BASE64_LENGTH,
	type RealtimeVoiceEvent,
	type RealtimeVoiceState,
	type RealtimeVoiceToolEvent,
} from '@shared/realtime_voice';
import { CLOCK_INTERVAL_MS, canCaptureAudio, dictationErrorMessage, ensureAppMicrophoneAccess } from './audio';
import { usePcmCapture } from './usePcmCapture';
import { usePcmPlayback } from './usePcmPlayback';
import { MAIN_AGENT_ID as HOME_AGENT_ID } from '@shared/agent_types';

export type RealtimeVoiceUiStatus = 'idle' | 'checking-permission' | RealtimeVoiceState | 'error';

const EARLY_AUDIO_LIMIT = REALTIME_VOICE_MAX_AUDIO_BASE64_LENGTH / 2;
const NOOP_CHAT_DISPATCH = (): void => undefined;

function isToolEvent(event: RealtimeVoiceEvent): event is RealtimeVoiceToolEvent {
	return (
		event.type === 'tool_call_start' ||
		event.type === 'tool_call_args_delta' ||
		event.type === 'tool_call_input' ||
		event.type === 'tool_permission_request' ||
		event.type === 'tool_call_result'
	);
}

function messageId(prefix: string, itemId?: string): string {
	return itemId
		? `${prefix}-${itemId}`
		: `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function needsVoiceConfiguration(message: string): boolean {
	return /api key|credential|provider|model|not configured|configuration/i.test(message);
}

export function useRealtimeVoice({
	chatSessionId,
	onClosed,
	closeOnError = true,
}: {
	readonly chatSessionId: string;
	readonly onClosed: () => void;
	readonly closeOnError?: boolean;
}) {
	const dispatchChat = useContext(HomeAgentContext)?.dispatchChat ?? NOOP_CHAT_DISPATCH;
	const [status, setStatus] = useState<RealtimeVoiceUiStatus>('idle');
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [requiresConfiguration, setRequiresConfiguration] = useState(false);
	const [elapsedMs, setElapsedMs] = useState(0);
	const [pendingPermission, setPendingPermission] = useState<PendingToolPermission>();
	const {
		analyser: captureAnalyser,
		isMuted,
		setMuted,
		start: startCapture,
		stop: stopCapture,
		stream,
	} = usePcmCapture();
	const {
		analyser: playbackAnalyser,
		enqueue: enqueuePlayback,
		isPlaying,
		release: releasePlayback,
		start: startPlayback,
		stop: stopPlayback,
	} = usePcmPlayback();

	const mountedRef = useRef(true);
	const onClosedRef = useRef(onClosed);
	const sessionIdRef = useRef<string | null>(null);
	const sessionChatIdRef = useRef<string | null>(null);
	const startPromiseRef = useRef<Promise<boolean> | null>(null);
	const startRunRef = useRef(0);
	const statusRef = useRef<RealtimeVoiceUiStatus>('idle');
	const startedAtMsRef = useRef(0);
	const clockRef = useRef<number | null>(null);
	const userTurnMessageIdsRef = useRef<Map<string, string>>(new Map());
	const pendingSessionEventsRef = useRef<RealtimeVoiceEvent[]>([]);
	const errorLatchedRef = useRef(false);

	const supportedModels = modelsFor('realtime-voice');
	const isConfigured = supportedModels.length > 0;
	const isSupported = canCaptureAudio();
	const isActive = status !== 'idle' && status !== 'error';
	const displayedStatus =
		isPlaying && (status === 'listening' || status === 'thinking' || status === 'speaking')
			? 'speaking'
			: status;
	const analyser = displayedStatus === 'speaking' ? playbackAnalyser : captureAnalyser;

	useEffect(() => {
		onClosedRef.current = onClosed;
	}, [onClosed]);

	useEffect(() => {
		statusRef.current = status;
	}, [status]);

	const stopClock = useCallback((): void => {
		if (clockRef.current === null) return;
		window.clearInterval(clockRef.current);
		clockRef.current = null;
	}, []);

	const releaseAudio = useCallback((): void => {
		stopClock();
		stopCapture();
		releasePlayback();
		if (mountedRef.current) {
			setElapsedMs(0);
			setPendingPermission(undefined);
		}
	}, [releasePlayback, stopCapture, stopClock]);

	const closeSession = useCallback(
		async (notify = true, asText = false): Promise<void> => {
			startRunRef.current += 1;
			const sessionId = sessionIdRef.current;
			sessionIdRef.current = null;
			sessionChatIdRef.current = null;
			if (mountedRef.current && statusRef.current !== 'error') setStatus('ending');
			releaseAudio();
			if (sessionId) {
				if (notify) dispatchChat({ type: 'complete_active', response: '', completedAtMs: Date.now(), runId: sessionId });
				const stopping = asText
					? window.models.realtimeVoice.continueAsText(sessionId)
					: window.models.realtimeVoice.stopSession(sessionId);
				await stopping.catch((error) => {
					if (!mountedRef.current) return;
					const message = dictationErrorMessage(error);
					setErrorMessage(message);
					setRequiresConfiguration(needsVoiceConfiguration(message));
				});
			}
			if (mountedRef.current && statusRef.current !== 'error') setStatus('idle');
			if (notify) onClosedRef.current();
		},
		[dispatchChat, releaseAudio]
	);

	const failSession = useCallback(
		(error: unknown, sessionId = sessionIdRef.current): void => {
			if (!sessionId || sessionIdRef.current !== sessionId) return;
			const message =
				typeof error === 'string' && error.trim() ? error : dictationErrorMessage(error);
			sessionIdRef.current = null;
			sessionChatIdRef.current = null;
			errorLatchedRef.current = true;
			setErrorMessage(message);
			setRequiresConfiguration(needsVoiceConfiguration(message));
			setStatus('error');
			dispatchChat({ type: 'error_active', errorText: message, completedAtMs: Date.now() });
			releaseAudio();
			void window.models.realtimeVoice.stopSession(sessionId).catch(() => undefined);
			if (closeOnError) onClosedRef.current();
		},
		[closeOnError, dispatchChat, releaseAudio]
	);

	const handleSessionEvent = useCallback(
		(event: RealtimeVoiceEvent): void => {
			if (errorLatchedRef.current) return;
			const sessionId = sessionIdRef.current;
			if (!sessionId) {
				if (startPromiseRef.current) pendingSessionEventsRef.current.push(event);
				return;
			}
			if (event.sessionId !== sessionId) return;

			if (isToolEvent(event)) {
				if (event.type === 'tool_permission_request') setPendingPermission(event);
				if (event.type === 'tool_call_result') {
					setPendingPermission((pending) =>
						pending?.toolCallId === event.toolCallId ? undefined : pending
					);
				}
				dispatchChat({
					type: 'apply_response_event',
					event,
					messageRunId: event.sessionId,
					receivedAtMs: Date.now(),
				});
				return;
			}

			switch (event.type) {
				case 'started':
					setStatus('listening');
					return;
				case 'state':
					setStatus(event.status);
					return;
				case 'input_speech_started':
					setPendingPermission((pending) => (pending?.spoken ? pending : undefined));
					stopPlayback();
					setStatus('listening');
					return;
				case 'input_speech_stopped':
					setStatus('thinking');
					return;
				case 'user_turn': {
					const turnKey = event.itemId ?? `turn-${userTurnMessageIdsRef.current.size}`;
					const transcript = event.transcript?.trim();
					const existingMessageId = userTurnMessageIdsRef.current.get(turnKey);
					if (existingMessageId) {
						if (transcript) {
							dispatchChat({
								type: 'update_user_message',
								messageId: existingMessageId,
								content: transcript,
							});
						}
						return;
					}
					const userMessageId = messageId('voice-user', event.itemId);
					userTurnMessageIdsRef.current.set(turnKey, userMessageId);
					dispatchChat({
						type: 'start_voice_turn',
						userMessageId,
						agentMessageId: messageId('voice-agent', event.itemId),
						runId: event.sessionId,
						content: transcript || '',
						startedAtMs: Date.now(),
					});
					return;
				}
				case 'assistant_transcript_delta':
					dispatchChat({
						type: 'apply_response_event',
						event: {
							type: 'text_delta',
							delta: event.delta,
							agentId: HOME_AGENT_ID,
							runId: event.sessionId,
						},
						receivedAtMs: Date.now(),
					});
					return;
				case 'assistant_transcript_final':
					dispatchChat({
						type: 'complete_active',
						response: event.text,
						completedAtMs: Date.now(),
					});
					return;
				case 'assistant_audio_delta':
					setStatus('speaking');
					enqueuePlayback(event.audio);
					return;
				case 'assistant_audio_done':
					return;
				case 'interrupted':
					setPendingPermission((pending) => (pending?.spoken ? pending : undefined));
					stopPlayback();
					dispatchChat({ type: 'complete_active', response: '', completedAtMs: Date.now() });
					setStatus('listening');
					return;
				case 'error': {
					failSession(event.message || i18next.t('voice.errors.realtime', 'Realtime Voice failed.'), sessionId);
					return;
				}
				case 'closed':
					sessionIdRef.current = null;
					dispatchChat({ type: 'complete_active', response: '', completedAtMs: Date.now() });
					releaseAudio();
					setStatus('idle');
					onClosedRef.current();
					return;
			}
		},
		[dispatchChat, enqueuePlayback, failSession, releaseAudio, stopPlayback]
	);

	useEffect(
		() => window.models.realtimeVoice.onSessionEvent(handleSessionEvent),
		[handleSessionEvent]
	);

	const start = useCallback((): Promise<boolean> => {
		if (sessionIdRef.current) return Promise.resolve(true);
		if (startPromiseRef.current) return startPromiseRef.current;

		const startPromise = (async (): Promise<boolean> => {
			errorLatchedRef.current = false;
			setPendingPermission(undefined);
			setErrorMessage(null);
			setRequiresConfiguration(false);
			pendingSessionEventsRef.current = [];
			if (!isConfigured) {
				errorLatchedRef.current = true;
				setErrorMessage(i18next.t('voice.errors.configure', 'Configure a supported realtime voice provider and model in Settings.'));
				setRequiresConfiguration(true);
				setStatus('error');
				return false;
			}
			if (!isSupported) {
				errorLatchedRef.current = true;
				setErrorMessage(i18next.t('voice.errors.realtimeUnsupported', 'Realtime voice is not supported in this environment.'));
				setStatus('error');
				return false;
			}

			const runId = startRunRef.current + 1;
			startRunRef.current = runId;
			setStatus('checking-permission');
			setElapsedMs(0);
			userTurnMessageIdsRef.current = new Map();

			try {
				await ensureAppMicrophoneAccess();
				if (startRunRef.current !== runId) return false;

				await startPlayback();
				if (startRunRef.current !== runId) return false;
				const earlyAudio: string[] = [];
				let earlyAudioLength = 0;
				const sendAudio = (sessionId: string, audio: string): void => {
					void window.models.realtimeVoice
						.appendAudio(sessionId, audio)
						.catch((error) => failSession(error, sessionId));
				};
				await startCapture((audio) => {
					const sessionId = sessionIdRef.current;
					if (sessionId) {
						sendAudio(sessionId, audio);
						return;
					}
					earlyAudio.push(audio);
					earlyAudioLength += audio.length;
					while (earlyAudioLength > EARLY_AUDIO_LIMIT)
						earlyAudioLength -= earlyAudio.shift()?.length ?? 0;
				});
				if (startRunRef.current !== runId) {
					releaseAudio();
					return false;
				}

				setStatus('connecting');
				const session = await window.models.realtimeVoice.startSession({ chatSessionId });
				if (startRunRef.current !== runId) {
					await window.models.realtimeVoice.stopSession(session.id).catch(() => undefined);
					releaseAudio();
					return false;
				}

				sessionIdRef.current = session.id;
				sessionChatIdRef.current = chatSessionId;
				for (const audio of earlyAudio.splice(0)) sendAudio(session.id, audio);
				setStatus('listening');
				const pendingEvents = pendingSessionEventsRef.current;
				pendingSessionEventsRef.current = [];
				for (const event of pendingEvents) handleSessionEvent(event);
				if (sessionIdRef.current !== session.id) return false;
				startedAtMsRef.current = Date.now();
				clockRef.current = window.setInterval(() => {
					setElapsedMs(Date.now() - startedAtMsRef.current);
				}, CLOCK_INTERVAL_MS);
				return true;
			} catch (error) {
				releaseAudio();
				if (startRunRef.current !== runId || !mountedRef.current) return false;
				const message = dictationErrorMessage(error);
				errorLatchedRef.current = true;
				setErrorMessage(message);
				setRequiresConfiguration(needsVoiceConfiguration(message));
				setStatus('error');
				return false;
			}
		})();
		startPromiseRef.current = startPromise;
		return startPromise.finally(() => {
			if (startPromiseRef.current === startPromise) startPromiseRef.current = null;
		});
	}, [
		chatSessionId,
		failSession,
		handleSessionEvent,
		isConfigured,
		isSupported,
		releaseAudio,
		startCapture,
		startPlayback,
	]);

	useEffect(() => {
		if (sessionChatIdRef.current && sessionChatIdRef.current !== chatSessionId) {
			void closeSession(false);
		}
	}, [chatSessionId, closeSession]);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			startRunRef.current += 1;
			pendingSessionEventsRef.current = [];
			const sessionId = sessionIdRef.current;
			sessionIdRef.current = null;
			sessionChatIdRef.current = null;
			releaseAudio();
			if (!sessionId) return;
			dispatchChat({ type: 'complete_active', response: '', completedAtMs: Date.now(), runId: sessionId });
			void window.models.realtimeVoice.stopSession(sessionId).catch(() => undefined);
		};
	}, [dispatchChat, releaseAudio]);

	return {
		analyser,
		elapsedMs,
		continueAsText: () => closeSession(true, true),
		end: closeSession,
		errorMessage,
		isActive,
		isConfigured,
		isMuted,
		isSupported,
		pendingPermission,
		requiresConfiguration,
		setMuted,
		start,
		status: displayedStatus,
		stream,
	};
}
