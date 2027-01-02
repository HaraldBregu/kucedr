import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { followCodex, type CodexEvent } from '../../../../src/main/terminal/codex';

const AT = Date.parse('2026-12-30T10:00:00.000Z');
let root: string;
let file: string;
let heard: [CodexEvent, number][];
let alive: boolean;
const line = (payload: object, at = AT, type = 'event_msg'): string => `${JSON.stringify({ timestamp: new Date(at).toISOString(), type, payload })}\n`;
const follow = (find: () => string | undefined = () => file, since = AT): ((anew?: boolean) => void) =>
	followCodex(find, () => alive, since, (event, at) => heard.push([event, at]));

beforeEach(() => {
	jest.useFakeTimers();
	root = mkdtempSync(path.join(tmpdir(), 'codex-follow-'));
	file = path.join(root, 'rollout.jsonl');
	heard = [];
	alive = true;
});
afterEach(() => {
	jest.useRealTimers();
	rmSync(root, { recursive: true, force: true });
});

it('hears each event once, in order, also one written in two parts', () => {
	writeFileSync(file, line({ type: 'task_started' }));
	follow();
	jest.advanceTimersByTime(1000);
	const next = line({ type: 'task_complete', last_agent_message: 'Grün.' }, AT + 5);
	const bytes = Buffer.from(next);
	const cut = bytes.indexOf(Buffer.from('ü')) + 1;
	appendFileSync(file, bytes.subarray(0, cut));
	jest.advanceTimersByTime(1000);
	expect(heard).toEqual([[{ type: 'task_started' }, AT]]);
	appendFileSync(file, bytes.subarray(cut));
	jest.advanceTimersByTime(3000);
	expect(heard).toEqual([
		[{ type: 'task_started' }, AT],
		[{ type: 'task_complete', last_agent_message: 'Grün.' }, AT + 5],
	]);
});

it('leaves out what came before, other records and lines it cannot read', () => {
	writeFileSync(file, line({ type: 'task_started' }, AT - 1) + line({ type: 'message', text: '"event_msg"' }, AT, 'response_item') + '{"type":"event_msg", broken\n' + line({ type: 'turn_aborted' }));
	follow();
	jest.advanceTimersByTime(1000);
	expect(heard).toEqual([[{ type: 'turn_aborted' }, AT]]);
});

it('waits for the file and reads at once when it is asked to', () => {
	const found: string[] = [];
	const now = follow(() => found[0]);
	jest.advanceTimersByTime(5000);
	writeFileSync(file, line({ type: 'task_started' }));
	found.push(file);
	now();
	expect(heard).toHaveLength(1);
});

it('goes over to the file of a new session', () => {
	writeFileSync(file, line({ type: 'task_started' }));
	const now = follow();
	now();
	appendFileSync(file, '{"half');
	now();
	file = path.join(root, 'next.jsonl');
	writeFileSync(file, line({ type: 'turn_aborted' }, AT + 1));
	now(true);
	expect(heard.map(([event]) => event.type)).toEqual(['task_started', 'turn_aborted']);
});

it('stops once the program has gone', () => {
	writeFileSync(file, '');
	follow();
	alive = false;
	jest.advanceTimersByTime(1000);
	expect(jest.getTimerCount()).toBe(0);
});
