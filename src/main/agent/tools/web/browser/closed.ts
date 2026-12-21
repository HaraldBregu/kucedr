import type { BrowserTab } from './pane';

export interface ClosedTab {
	readonly workspace: string;
	readonly chat: string;
	readonly pinned?: boolean;
	readonly index: number;
	readonly pages: NonNullable<BrowserTab['pending']>;
}

export const closedTabs: ClosedTab[] = [];
