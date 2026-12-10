import type { BotAvatar } from '@shared/bot';

const SHADOWS: readonly BotAvatar['shadow'][] = ['none', 'soft', 'hard', 'glow'];

// Mid lightness and strong saturation keep the mark readable on light and dark sidebars.
function hex(hue: number, saturation: number, lightness: number): string {
	const s = saturation / 100;
	const l = lightness / 100;
	const channel = (n: number): string => {
		const k = (n + hue / 30) % 12;
		const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
		return Math.round(value * 255).toString(16).padStart(2, '0');
	};
	return `#${channel(0)}${channel(8)}${channel(4)}`;
}

export function avatarStyles(count = 12): BotAvatar[] {
	return Array.from({ length: count }, (_, index) => {
		const hue = Math.floor(Math.random() * 360);
		const solid = index % 4 === 0;
		return {
			from: hex(hue, 70 + Math.random() * 20, 45 + Math.random() * 10),
			to: solid ? hex(hue, 75, 50) : hex((hue + 40 + Math.random() * 100) % 360, 70 + Math.random() * 20, 45 + Math.random() * 10),
			angle: Math.floor(Math.random() * 8) * 45,
			shadow: SHADOWS[index % SHADOWS.length],
		};
	});
}
