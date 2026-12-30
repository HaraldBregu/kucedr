import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Editor } from '@tiptap/react';
import { useAudioRecorder, useRealtimeDictation, useVoiceButtonMode } from '.';
import { dictationLanguage } from './language';
import { voiceButtonMode as readVoiceButtonMode } from './mode';
import { fileToSttAudioInput } from './stt';
import { useInsertion } from './useInsertion';
import { useSilence } from './useSilence';
import type { useVoiceMode } from './useVoiceMode';
import { giveDraft } from '../draft/give';
import { APP_EVENTS } from '@/lib/events';
import { active } from '@/spaces/active';

// Dictation into the prompt: live, or recorded and then transcribed, as set in Settings.
export function useVoiceInput({
	voice,
	editor,
	sessionId,
	loading,
	onSend,
	onSettings,
	model,
}: {
	readonly voice: ReturnType<typeof useVoiceMode>;
	readonly editor: Editor | null;
	// The chat the prompt belongs to.
	readonly sessionId: string;
	// A reply is being written, so dictation cannot start.
	readonly loading: boolean;
	// Sends what the prompt holds.
	readonly onSend: () => void;
	// Opens the microphone settings, offered when the microphone is the problem.
	readonly onSettings?: () => void;
	// The speech-to-text model of the chat's bot; without it the one in Settings writes.
	readonly model?: { providerId: string; modelId: string };
}) {
	const { t } = useTranslation();
	const { mode, setMode, voiceMode, setVoiceMode, activeDictationMode, setActiveDictationMode, updateMode } = voice;
	const insertion = useInsertion(editor, sessionId);
	const dictation = useRealtimeDictation({
		onTranscript: insertion.write,
		onClosed: () => {
			if (activeDictationMode === 'dictate') updateMode('chat');
		},
	});
	const recorder = useAudioRecorder({ onEnded: () => void confirmDictation() });
	const voiceButtonMode = useVoiceButtonMode(model);
	const [transcriptionErrorMessage, setTranscriptionErrorMessage] = useState<string | null>(null);
	const [transcribingRecording, setTranscribingRecording] = useState(false);
	const transcriptionRunRef = useRef(0);
	const dictationStatus = dictation.status;
	const recorderStatus = recorder.status;
	const dictationBusy =
		dictationStatus === 'checking-permission' ||
		dictationStatus === 'connecting' ||
		dictationStatus === 'finishing';
	const recordingBusy =
		recorderStatus === 'checking-permission' ||
		recorderStatus === 'stopping' ||
		transcribingRecording;
	const voiceBusy = dictationBusy || recordingBusy;
	const activeVoiceElapsedMs =
		activeDictationMode === 'record' ? recorder.elapsedMs : dictation.elapsedMs;
	const activeVoiceMuted = activeDictationMode === 'record' ? recorder.isMuted : dictation.isMuted;
	const activeVoiceStream = activeDictationMode === 'record' ? recorder.stream : dictation.stream;
	const activeVoiceSetMuted =
		activeDictationMode === 'record' ? recorder.setMuted : dictation.setMuted;
	const voiceErrorMessage =
		transcriptionErrorMessage ?? recorder.errorMessage ?? dictation.errorMessage;
	const voiceErrorAction = onSettings && /micro(ph|f)on/i.test(voiceErrorMessage ?? '')
		? {
				label: t('settings.access.openMicrophone'),
				action: onSettings,
			}
		: undefined;
	const voiceButtonDisabledReason =
		voiceButtonMode === 'disabled'
			? t('composer.dictation.choose', 'Choose a speech-to-text provider and model in Settings.')
			: voiceBusy
				? t('composer.dictation.busy', 'Wait for the current voice operation to finish.')
				: loading
					? t('composer.dictation.waitForReply', 'Wait for the current response to finish.')
					: undefined;

	const live = activeDictationMode === 'dictate' || dictationStatus === 'finishing';
	const sendingRef = useRef(false);

	// Live words cannot follow into another chat's prompt, so opening one ends the dictation; what was written stays in its chat.
	const dictatedChatRef = useRef(sessionId);
	useEffect(() => {
		if (dictatedChatRef.current === sessionId) return;
		dictatedChatRef.current = sessionId;
		sendingRef.current = false;
		if (activeDictationMode === 'dictate') updateMode('chat');
	}, [activeDictationMode, sessionId, updateMode]);

	useEffect(() => {
		if (!sendingRef.current || live) return;
		sendingRef.current = false;
		if (dictationStatus !== 'error') onSend();
	});

	// The mode is shared, so a transcription that ends after its page was left must not end a dictation started on the next one.
	const leftRef = useRef(false);
	useEffect(() => {
		leftRef.current = false;
		return () => {
			leftRef.current = true;
			setMode('chat');
		};
	}, [setMode]);

	const returnToChat = (): void => {
		if (!leftRef.current) updateMode('chat');
	};

	const startedModelRef = useRef(model);
	const startDictation = async (): Promise<void> => {
		setTranscriptionErrorMessage(null);
		const buttonMode =
			voiceButtonMode === 'disabled'
				? await readVoiceButtonMode(model).catch(() => voiceButtonMode)
				: voiceButtonMode;
		if (buttonMode === 'disabled') {
			setTranscriptionErrorMessage(t('composer.dictation.choose', 'Choose a speech-to-text provider and model in Settings.'));
			return;
		}
		insertion.begin();
		startedModelRef.current = model;
		setActiveDictationMode(buttonMode);
		setVoiceMode('dictation');
		updateMode('voice');
		const started = buttonMode === 'record' ? await recorder.start() : await dictation.start(model);
		if (!started) updateMode('chat');
	};

	const cancelDictation = async (): Promise<void> => {
		sendingRef.current = false;
		transcriptionRunRef.current += 1;
		setTranscribingRecording(false);
		if (activeDictationMode === 'record') {
			await recorder.cancel();
		} else {
			await dictation.cancel();
		}
		returnToChat();
	};

	const confirmDictation = async (): Promise<void> => {
		if (recorderStatus === 'stopping' || transcribingRecording || dictationStatus === 'finishing') return;
		if (activeDictationMode === 'record' || recorderStatus === 'recording') {
			const runId = transcriptionRunRef.current + 1;
			transcriptionRunRef.current = runId;
			const workspace = active.id;
			setTranscribingRecording(true);
			setTranscriptionErrorMessage(null);

			try {
				const recording = await recorder.stop();
				if (!recording) {
					returnToChat();
					return;
				}

				try {
					const result = await window.models.transcribe.transcribe({
						audio: await fileToSttAudioInput(recording.file),
						language: dictationLanguage(),
						...startedModelRef.current,
					});
					const text = result.text.trim();
					if (transcriptionRunRef.current === runId && !insertion.write(text) && text) giveDraft(sessionId, text, workspace);
				} finally {
					if (recording.url) URL.revokeObjectURL(recording.url);
				}
			} catch (error) {
				const message =
					error instanceof Error && error.message.trim()
						? error.message
						: t('settings.modelServices.testTranscribeError', 'Speech transcription failed.');
				if (transcriptionRunRef.current === runId) setTranscriptionErrorMessage(message);
			} finally {
				if (transcriptionRunRef.current === runId) {
					setTranscribingRecording(false);
					returnToChat();
				}
			}
			return;
		}

		await dictation.finish();
		returnToChat();
	};

	// Each live word writes the whole dictated text again, so a message waits for the last one, else its text would come back after it.
	const send = (): void => {
		if (!live) return onSend();
		sendingRef.current = true;
		void confirmDictation();
	};

	// Only Cancel throws away what was said: a reply, a shortcut or another chat ends the dictation as Confirm does.
	useEffect(() => {
		if (mode !== 'chat') return;
		if (dictationStatus === 'recording' || recorderStatus === 'recording') void confirmDictation();
		else if (dictationStatus === 'checking-permission' || dictationStatus === 'connecting') void dictation.cancel();
		else if (recorderStatus === 'checking-permission') void recorder.cancel();
	});

	useSilence(voiceMode === 'dictation' ? activeVoiceStream : null, (heard) =>
		void (heard ? confirmDictation() : cancelDictation())
	);
	useEffect(() => {
		const toggle = (): void => {
			if (voiceMode === 'dictation') {
				if (!voiceBusy) void confirmDictation();
			} else if (mode === 'chat' && !voiceBusy && !loading) void startDictation();
		};
		const cancel = (event: KeyboardEvent): void => {
			if (event.key === 'Escape' && voiceMode === 'dictation') void cancelDictation();
		};
		window.addEventListener(APP_EVENTS.dictate, toggle);
		window.addEventListener('keydown', cancel);
		return () => {
			window.removeEventListener(APP_EVENTS.dictate, toggle);
			window.removeEventListener('keydown', cancel);
		};
	});

	return {
		buttonMode: voiceButtonMode,
		busy: voiceBusy,
		disabledReason: voiceButtonDisabledReason,
		error: voiceErrorMessage,
		errorAction: voiceErrorAction,
		start: startDictation,
		cancel: cancelDictation,
		confirm: confirmDictation,
		send,
		elapsedMs: activeVoiceElapsedMs,
		muted: activeVoiceMuted,
		stream: activeVoiceStream,
		setMuted: activeVoiceSetMuted,
		status: activeDictationMode === 'record' ? (transcribingRecording ? t('settings.modelServices.testTranscribeTranscribing', 'Transcribing…') : t('composer.dictation.recording', 'Recording')) : dictationBusy ? (dictationStatus === 'finishing' ? t('composer.dictation.finishing', 'Finishing…') : t('voice.status.connecting', 'Connecting…')) : t('voice.status.listening', 'Listening'),
	};
}
