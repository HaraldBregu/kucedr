import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAudioRecorder, useRealtimeDictation, useVoiceButtonMode } from '../hooks';
import { dictationLanguage } from '../hooks/language';
import { fileToSttAudioInput } from '../hooks/stt';
import { useSilence } from '../hooks/useSilence';
import type { Live } from './live';

// Dictation into a terminal, live or recorded as the speech-to-text model in Settings allows: what was said is put where one
// types once it ends, as a paste with a space after it, so nothing runs by it and the next words do not join it. It ends by
// itself after a pause, and with nothing said it is dropped.
export function useDictate(live: Live | undefined) {
	const { t } = useTranslation();
	const mode = useVoiceButtonMode();
	const said = useRef('');
	const run = useRef(0);
	const [writing, setWriting] = useState(false);
	const [failure, setFailure] = useState<string | null>(null);
	const dictation = useRealtimeDictation({
		onTranscript: (text) => {
			said.current = text;
		},
		onClosed: () => undefined,
	});
	const recorder = useAudioRecorder({ onEnded: () => void confirm() });
	const stream = recorder.stream ?? dictation.stream;
	const listening = Boolean(stream);
	const busy =
		writing ||
		recorder.status === 'checking-permission' ||
		recorder.status === 'stopping' ||
		dictation.status === 'checking-permission' ||
		dictation.status === 'connecting' ||
		dictation.status === 'finishing';

	useEffect(() => {
		if (dictation.stream || (dictation.status !== 'idle' && dictation.status !== 'error')) return;
		if (said.current) live?.insert(`${said.current} `);
		said.current = '';
	}, [dictation.status, dictation.stream, live]);

	const start = async (): Promise<void> => {
		setFailure(mode === 'disabled' ? t('composer.dictation.choose', 'Choose a speech-to-text provider and model in Settings.') : null);
		if (mode === 'disabled') return;
		said.current = '';
		await (mode === 'record' ? recorder.start() : dictation.start());
	};

	const cancel = async (): Promise<void> => {
		run.current += 1;
		setWriting(false);
		await (mode === 'record' ? recorder.cancel() : dictation.cancel());
		live?.focus();
	};

	const confirm = async (): Promise<void> => {
		if (mode !== 'record') return dictation.finish();
		const id = ++run.current;
		setWriting(true);
		setFailure(null);
		try {
			const recording = await recorder.stop();
			if (!recording) return;
			if (recording.url) URL.revokeObjectURL(recording.url);
			const result = await window.models.transcribe.transcribe({ audio: await fileToSttAudioInput(recording.file), language: dictationLanguage() });
			if (run.current === id && result.text.trim()) live?.insert(`${result.text.trim()} `);
		} catch (error) {
			if (run.current === id) setFailure(error instanceof Error && error.message.trim() ? error.message : t('settings.modelServices.testTranscribeError', 'Speech transcription failed.'));
		} finally {
			if (run.current === id) setWriting(false);
		}
	};

	useSilence(stream, (heard) => void (heard ? confirm() : cancel()));

	return {
		mode,
		listening,
		busy,
		elapsedMs: recorder.stream ? recorder.elapsedMs : dictation.elapsedMs,
		error: failure ?? recorder.errorMessage ?? dictation.errorMessage,
		cancel,
		confirm,
		toggle: (): void => {
			if (listening) void confirm();
			else if (!busy) void start();
		},
	};
}
