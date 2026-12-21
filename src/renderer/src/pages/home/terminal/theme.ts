import type { ITheme } from '@xterm/xterm';

// The app's own theme for a terminal: its text color on the app's background, which is left clear here, and a selection
// that shows on light and dark alike.
export function theme(color: string, dark: boolean): ITheme {
	return {
		background: '#00000000',
		foreground: color,
		cursor: color,
		selectionBackground: dark ? '#ffffff40' : '#00000026',
	};
}
