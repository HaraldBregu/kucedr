import { editSessions } from './sessions';

// Marks the sessions of a bot's notes whose program runs no more as closed: one that ran on while the app was closed, or ended with
// the computer, had nobody to do it. runs: whether the program of a chat runs.
export function noteGone(folder: string, runs: (chat: string) => boolean): void {
	editSessions(folder, (lines) => lines.map((line) => line.replace(/^(- [^,]*, [^,]*, chat ([^:]+): )open\./u, (whole, start: string, chat: string) => (runs(chat) ? whole : `${start}closed.`))));
}
