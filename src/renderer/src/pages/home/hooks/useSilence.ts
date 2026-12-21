import { useEffect, useRef } from 'react';

const POLL_MS = 100;
const SPEECH_LEVEL = 6;
const SILENCE_MS = 2500;
const IDLE_MS = 10_000;

export function useSilence(stream: MediaStream | null, onSilence: (heard: boolean) => void): void {
	const onSilenceRef = useRef(onSilence);

	useEffect(() => {
		onSilenceRef.current = onSilence;
	});

	useEffect(() => {
		if (!stream) return;
		const context = new AudioContext();
		const analyser = context.createAnalyser();
		analyser.fftSize = 2048;
		context.createMediaStreamSource(stream).connect(analyser);
		const samples = new Uint8Array(analyser.fftSize);
		let heard = false;
		let quietSinceMs = Date.now();
		const timer = window.setInterval(() => {
			analyser.getByteTimeDomainData(samples);
			const now = Date.now();
			if (samples.some((sample) => Math.abs(sample - 128) > SPEECH_LEVEL)) {
				heard = true;
				quietSinceMs = now;
				return;
			}
			if (now - quietSinceMs < (heard ? SILENCE_MS : IDLE_MS)) return;
			window.clearInterval(timer);
			onSilenceRef.current(heard);
		}, POLL_MS);
		return () => {
			window.clearInterval(timer);
			void context.close().catch(() => undefined);
		};
	}, [stream]);
}
