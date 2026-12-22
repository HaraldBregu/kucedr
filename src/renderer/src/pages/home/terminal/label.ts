import type { Live } from './live';

// What a terminal is called when the user gave it no name: the title of the program that runs in it, else the command, else
// its shell. A shell that marks no commands is called by the title it was given.
export function label({ program, shell, title, track }: Live): string | undefined {
	const command = track.current?.output && track.current.text.split('\n')[0];
	return title || command || shell || program;
}
