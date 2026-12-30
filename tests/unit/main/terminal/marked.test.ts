import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { marked } from '../../../../src/main/terminal/marked';

const DAY = 86_400_000;
const thread = (last: number): string => `0199aaaa-0000-7000-8000-00000000000${last}`;
let home: string;
const kept = (last: number, at: Date, mark: string, source = 'user'): string => {
	const folder = path.join(home, 'sessions', String(at.getFullYear()), String(at.getMonth() + 1).padStart(2, '0'), String(at.getDate()).padStart(2, '0'));
	mkdirSync(folder, { recursive: true });
	const file = path.join(folder, `rollout-${at.toISOString().slice(0, 19).replaceAll(':', '-')}-${thread(last)}.jsonl`);
	writeFileSync(file, `${JSON.stringify({ type: 'session_meta', payload: { thread_source: source, instructions: `You are Brunel. (${mark})` } })}\n`);
	utimesSync(file, at, at);
	return file;
};

beforeEach(() => {
	home = mkdtempSync(path.join(tmpdir(), 'codex-marked-'));
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

it('finds the newest session of the chat among those of others', () => {
	const now = Date.now();
	kept(1, new Date(now - 9 * DAY), 'kucedr-chat-a');
	const newest = kept(2, new Date(now - 3 * DAY), 'kucedr-chat-a');
	kept(3, new Date(now), 'kucedr-chat-b');
	expect(marked('kucedr-chat-a', home)).toEqual({ thread: thread(2), file: newest });
	expect(marked('kucedr-chat-c', home)).toBeUndefined();
});

it('leaves out what a subagent or side chat of it wrote', () => {
	const now = Date.now();
	const own = kept(1, new Date(now - 2 * DAY), 'kucedr-chat-a');
	kept(2, new Date(now), 'kucedr-chat-a', 'subagent');
	expect(marked('kucedr-chat-a', home)).toEqual({ thread: thread(1), file: own });
});

it('takes only a session written since the program started', () => {
	const now = Date.now();
	kept(1, new Date(now - 5 * DAY), 'kucedr-chat-a');
	expect(marked('kucedr-chat-a', home, now - DAY)).toBeUndefined();
	const fresh = kept(2, new Date(now), 'kucedr-chat-a');
	expect(marked('kucedr-chat-a', home, now - DAY)).toEqual({ thread: thread(2), file: fresh });
});

it('finds nothing where Codex never ran', () => {
	expect(marked('kucedr-chat-a', path.join(home, 'none'))).toBeUndefined();
});
