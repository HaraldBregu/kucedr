export type SidebarSide = 'left' | 'right';

export const DEFAULT_SIDEBAR_WIDTH = 360;
export const MIN_SIDEBAR_WIDTH = 360;
export const NARROW_MIN_SIDEBAR_WIDTH = 240;
export const MAX_SIDEBAR_WIDTH = 480;

export interface PageState {
	readonly isSidebarVisible: boolean;
	readonly sidebarSide: SidebarSide;
	readonly isHeaderVisible: boolean;
	readonly sidebarOpen: boolean;
	readonly sidebarOpenMobile: boolean;
}

export const INITIAL_PAGE_STATE: PageState = {
	isSidebarVisible: true,
	sidebarSide: 'left',
	isHeaderVisible: true,
	sidebarOpen: true,
	sidebarOpenMobile: false,
};
