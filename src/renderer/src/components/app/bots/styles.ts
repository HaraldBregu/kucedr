import type { BotAvatar } from '@shared/bot';
import { IMAGES } from './images';

const SHADOWS: readonly BotAvatar['shadow'][] = ['none', 'soft', 'hard', 'glow'];

// Mid lightness and strong saturation keep the mark readable on the white tile.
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

export const collections: Record<string, string[]> = { bots: [] };
for (const image of Object.keys(IMAGES)) {
	const collection = image.slice(0, Math.max(0, image.lastIndexOf('-'))) || 'bots';
	(collections[collection] ??= []).push(image);
}

// One style per picture.
export function avatarStyles(collection = 'bots'): BotAvatar[] {
	return collections[collection].map((image, index) => {
		const color = hex(Math.floor(Math.random() * 360), 70 + Math.random() * 20, 45 + Math.random() * 10);
		return {
			from: color,
			to: color,
			angle: 0,
			shadow: SHADOWS[index % SHADOWS.length],
			image,
		};
	});
}
