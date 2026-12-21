import type { ITheme } from '@xterm/xterm';

// macOS Terminal's Basic profile: black on white, or white on black in dark mode, with Terminal's ANSI colors and the
// system's selection color. The background is the pane's, so it is left clear here.
export function theme(dark: boolean): ITheme {
	return {
		background: '#00000000',
		foreground: dark ? '#ffffff' : '#000000',
		cursor: dark ? '#ffffff' : '#000000',
		cursorAccent: dark ? '#000000' : '#ffffff',
		selectionBackground: dark ? '#3f638b' : '#b3d7ff',
		black: '#000000',
		red: '#c23621',
		green: '#25bc24',
		yellow: '#adad27',
		blue: '#492ee1',
		magenta: '#d338d3',
		cyan: '#33bbc8',
		white: '#cbcccd',
		brightBlack: '#818383',
		brightRed: '#fc391f',
		brightGreen: '#31e722',
		brightYellow: '#eaec23',
		brightBlue: '#5833ff',
		brightMagenta: '#f935f8',
		brightCyan: '#14f0f0',
		brightWhite: '#e9ebeb',
	};
}
