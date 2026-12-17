import type { Layout } from './layout';

export interface Frame {
	readonly id: string;
	readonly left: number;
	readonly top: number;
	readonly width: number;
	readonly height: number;
}

// Where each pane of a layout goes, in percent of the terminal's area.
// ponytail: every split is in halves; a ratio per split and a divider to drag it, when panes need other sizes.
export function frames(layout: Layout, left = 0, top = 0, width = 100, height = 100): Frame[] {
	if (typeof layout === 'string') return [{ id: layout, left, top, width, height }];
	return layout.down
		? [...frames(layout.first, left, top, width, height / 2), ...frames(layout.second, left, top + height / 2, width, height / 2)]
		: [...frames(layout.first, left, top, width / 2, height), ...frames(layout.second, left + width / 2, top, width / 2, height)];
}
