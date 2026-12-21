import type { Layout } from './layout';

export interface Frame {
	readonly id: string;
	readonly left: number;
	readonly top: number;
	readonly width: number;
	readonly height: number;
}

// Where each pane of a layout goes, in percent of the terminal's area.
export function frames(layout: Layout, left = 0, top = 0, width = 100, height = 100): Frame[] {
	if (typeof layout === 'string') return [{ id: layout, left, top, width, height }];
	const { down, size, first, second } = layout;
	return down
		? [...frames(first, left, top, width, height * size), ...frames(second, left, top + height * size, width, height * (1 - size))]
		: [...frames(first, left, top, width * size, height), ...frames(second, left + width * size, top, width * (1 - size), height)];
}
