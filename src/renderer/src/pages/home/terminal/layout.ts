// The panes of a chat's terminal: one pane's id, or two layouts side by side, or one above the other when down, the first
// taking size of their space, from 0 to 1.
export type Layout = string | { readonly down: boolean; readonly size: number; readonly first: Layout; readonly second: Layout };

// The layout with the pane split in two, the added pane after it, or without the pane when none is added, its place going
// to the pane or panes it was split from; undefined when its only pane goes.
export function layout(current: Layout, id: string, added?: { readonly id: string; readonly down: boolean }): Layout | undefined {
	if (typeof current === 'string') {
		if (current !== id) return current;
		return added ? { down: added.down, size: 0.5, first: id, second: added.id } : undefined;
	}
	const first = layout(current.first, id, added);
	const second = layout(current.second, id, added);
	if (first === undefined) return second;
	if (second === undefined) return first;
	return { ...current, first, second };
}
