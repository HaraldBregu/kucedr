export const WINDOW_SIZES = {
	'650x850': { width: 650, height: 850 },
	'900x700': { width: 900, height: 700 },
	'1000x700': { width: 1000, height: 700 },
	'1200x800': { width: 1200, height: 800 },
	'1440x900': { width: 1440, height: 900 },
} as const;

export type WindowSize = keyof typeof WINDOW_SIZES;

export const DEFAULT_WINDOW_SIZE: WindowSize = '1200x800';
