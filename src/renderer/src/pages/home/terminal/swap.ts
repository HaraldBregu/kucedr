import type { Layout } from './layout';

// The layout with two panes in each other's place.
export function swap(layout: Layout, a: string, b: string): Layout {
	if (typeof layout === 'string') return layout === a ? b : layout === b ? a : layout;
	return { down: layout.down, first: swap(layout.first, a, b), second: swap(layout.second, a, b) };
}
