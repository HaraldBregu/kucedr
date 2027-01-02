import type { Frame } from './frames';

// The pane beside another in a direction: of those that begin past its edge and lie along it, the closest.
export function near(frames: readonly Frame[], id: string, way: 'left' | 'right' | 'up' | 'down'): string | undefined {
	const from = frames.find((frame) => frame.id === id);
	if (!from) return undefined;
	const [start, length, across, breadth] = way === 'left' || way === 'right' ? (['left', 'width', 'top', 'height'] as const) : (['top', 'height', 'left', 'width'] as const);
	const back = way === 'left' || way === 'up';
	const middle = from[across] + from[breadth] / 2;
	const distance = (frame: Frame): number => (back ? from[start] - (frame[start] + frame[length]) : frame[start] - (from[start] + from[length]));
	return frames
		.filter((frame) => frame.id !== id && distance(frame) > -0.5 && frame[across] <= middle && frame[across] + frame[breadth] >= middle)
		.sort((a, b) => distance(a) - distance(b))[0]?.id;
}
