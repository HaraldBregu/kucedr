import type { ITheme } from '@xterm/xterm';
import { hex } from './hex';

const light: ITheme = {
	black: '#171717',
	red: '#dc2626',
	green: '#15803d',
	yellow: '#a16207',
	blue: '#2563eb',
	magenta: '#a21caf',
	cyan: '#0e7490',
	white: '#737373',
	brightBlack: '#525252',
	brightRed: '#b91c1c',
	brightGreen: '#166534',
	brightYellow: '#854d0e',
	brightBlue: '#1d4ed8',
	brightMagenta: '#86198f',
	brightCyan: '#155e75',
	brightWhite: '#404040',
};

const dark: ITheme = {
	black: '#262626',
	red: '#f87171',
	green: '#4ade80',
	yellow: '#facc15',
	blue: '#60a5fa',
	magenta: '#e879f9',
	cyan: '#22d3ee',
	white: '#d4d4d4',
	brightBlack: '#737373',
	brightRed: '#fca5a5',
	brightGreen: '#86efac',
	brightYellow: '#fde047',
	brightBlue: '#93c5fd',
	brightMagenta: '#f0abfc',
	brightCyan: '#67e8f9',
	brightWhite: '#fafafa',
};

// The app's own theme for the terminal in host: the page's background and its text a bit paler, and the app's accent colors, in
// tones that read on it. The background is a plain color, since programs ask for it to tell a light terminal from a dark one.
export function theme(host: HTMLElement): ITheme {
	const style = getComputedStyle(host);
	const background = hex(style.getPropertyValue('--background'));
	const text = style.getPropertyValue('--foreground');
	const foreground = hex(background, text, 0.8);
	const isDark = document.documentElement.classList.contains('dark');
	return {
		...(isDark ? dark : light),
		background,
		foreground,
		cursor: foreground,
		cursorAccent: background,
		selectionBackground: isDark ? '#ffffff40' : '#00000026',
		// Text shown in reverse would keep the background's color, unreadable on a selection.
		selectionForeground: foreground,
		scrollbarSliderBackground: `${foreground}26`,
		scrollbarSliderHoverBackground: `${foreground}40`,
		scrollbarSliderActiveBackground: `${foreground}59`,
		overviewRulerBorder: '#00000000',
	};
}
