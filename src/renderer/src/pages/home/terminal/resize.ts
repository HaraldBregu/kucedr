import type { Layout } from './layout';

// The layout with the split at a divider's path giving its first half that size of its space.
export function resize(layout: Layout, path: string, size: number): Layout {
	if (typeof layout === 'string') return layout;
	if (path === '') return { ...layout, size };
	return path[0] === '0' ? { ...layout, first: resize(layout.first, path.slice(1), size) } : { ...layout, second: resize(layout.second, path.slice(1), size) };
}
