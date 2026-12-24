import { BEAT_MS, onBeat } from './beat';

// A running CSS animation makes Chromium draw the window on every refresh of the screen, 120 times a second on many. Endless
// ones are paused here and moved on by hand, every second beat, which is as often as the system's own spinner steps.
export function stepAnimations(): void {
	let stepping = false;
	const next = (): void => onBeat(() => onBeat(step));
	const step = (): void => {
		const endless = document
			.getAnimations()
			.filter((animation) => animation.effect?.getComputedTiming().iterations === Infinity);
		stepping = endless.length > 0;
		if (stepping) next();
		for (const animation of endless) if (animation.playState === 'running') animation.pause();
		for (const animation of endless)
			animation.currentTime = Number(animation.currentTime) + BEAT_MS * 2;
	};
	document.addEventListener('animationstart', () => {
		if (!stepping) next();
		stepping = true;
	});
}
