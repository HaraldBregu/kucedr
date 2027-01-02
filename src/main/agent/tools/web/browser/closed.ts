import type { BrowserTab } from './pane';

interface ClosedTab {
	readonly workspace: string;
	readonly chat: string;
	readonly pinned?: boolean;
	readonly index: number;
	readonly pages: NonNullable<BrowserTab['pending']>;
}

export const closedTabs: ClosedTab[] = [];
