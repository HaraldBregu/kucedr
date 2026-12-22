import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

interface Part {
	readonly type?: string;
	readonly text?: string;
	readonly name?: string;
	readonly input?: { readonly summary?: string };
}

// What Cline answered to a task it ran without its TUI, and when it ended, from the session it saved, since what it prints of a
// long answer is cut short: the summary it submitted at the end, else its last words. Several can run at once, so the chat's
// session is the one whose prompt carries the chat's mark (see bot.ts). since: when it was started; the ids start with the time.
export function clineAnswer(mark: string, sessions: string, since: number): { readonly reply: string; readonly endedAt: number } | undefined {
	const file = (id: string, kind = ''): string => path.join(sessions, id, `${id}${kind}.json`);
	try {
		const id = readdirSync(sessions)
			.sort()
			.find((name) => Number.parseInt(name) >= since && existsSync(file(name, '.messages')) && readFileSync(file(name, '.messages'), 'utf8').includes(mark));
		if (!id) return undefined;
		const { messages } = JSON.parse(readFileSync(file(id, '.messages'), 'utf8')) as { messages: { role: string; content: Part[] }[] };
		const parts = messages.filter((message) => message.role === 'assistant').flatMap((message) => message.content);
		const reply = parts.findLast((part) => part.name === 'submit_and_exit')?.input?.summary || parts.findLast((part) => part.type === 'text' && part.text?.trim())?.text;
		const { ended_at: ended } = JSON.parse(readFileSync(file(id), 'utf8')) as { ended_at?: string };
		return reply ? { reply, endedAt: Date.parse(ended ?? '') || Date.now() } : undefined;
	} catch {
		return undefined;
	}
}
