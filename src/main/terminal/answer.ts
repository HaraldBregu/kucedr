import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { handed } from './handed';

interface Part {
	readonly type?: string;
	readonly text?: string;
	readonly name?: string;
	readonly input?: { readonly summary?: string };
}

// What Cline answered to a task it ran without its TUI, from the session it saved, since what it prints of a long answer is cut
// short: the summary it submitted at the end, else its last words. since: when it was started; the ids start with the time.
export function clineAnswer(task: string, sessions: string, since: number): string | undefined {
	const plain = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 200);
	try {
		const saved = (id: string, kind: string): Record<string, unknown> => JSON.parse(readFileSync(path.join(sessions, id, `${id}${kind}.json`), 'utf8'));
		const id = readdirSync(sessions)
			.filter((name) => Number.parseInt(name) >= since)
			.sort()
			.findLast((name) => plain(String(saved(name, '').prompt)) === plain(handed(task)));
		if (!id) return undefined;
		const parts = (saved(id, '.messages').messages as { role: string; content: Part[] }[]).filter((message) => message.role === 'assistant').flatMap((message) => message.content);
		return parts.findLast((part) => part.name === 'submit_and_exit')?.input?.summary || parts.findLast((part) => part.type === 'text' && part.text?.trim())?.text;
	} catch {
		return undefined;
	}
}
