export const BEAT_MS = 66;

const due: (() => void)[] = [];

// Everything that runs on a beat lands in one frame.
// ponytail: 15 a second for streamed text, half of it for spinners; a lower number is smoother and costs more
export function onBeat(run: () => void): void {
	if (due.push(run) > 1) return;
	window.setTimeout(
		() => {
			for (const next of due.splice(0)) next();
		},
		Math.ceil(BEAT_MS - (performance.now() % BEAT_MS))
	);
}
