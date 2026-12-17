import type { Layout } from './layout';

export interface Divider {
	// The way to its split from the top of the layout: 0 for each first half taken, 1 for each second.
	readonly path: string;
	readonly down: boolean;
	readonly size: number;
	readonly left: number;
	readonly top: number;
	readonly width: number;
	readonly height: number;
}

// The line between the two halves of each split of a layout, with the split's area in percent of the terminal's.
export function dividers(layout: Layout, path = '', left = 0, top = 0, width = 100, height = 100): Divider[] {
	if (typeof layout === 'string') return [];
	const { down, size, first, second } = layout;
	return [
		{ path, down, size, left, top, width, height },
		...(down
			? [...dividers(first, `${path}0`, left, top, width, height * size), ...dividers(second, `${path}1`, left, top + height * size, width, height * (1 - size))]
			: [...dividers(first, `${path}0`, left, top, width * size, height), ...dividers(second, `${path}1`, left + width * size, top, width * (1 - size), height)]),
	];
}
