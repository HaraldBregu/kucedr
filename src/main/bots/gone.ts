import { editSessions } from './sessions';

export function noteGone(folder: string, runs: (chat: string) => boolean): void {
	editSessions(folder, (lines) => lines.map((line) => line.replace(/^(- [^,]*, [^,]*, chat ([^:]+): )open\./u, (whole, start: string, chat: string) => (runs(chat) ? whole : `${start}closed.`))));
}
