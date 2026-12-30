import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { continued } from '../../../../src/main/terminal/continued';

const ENDED = Date.parse('2026-12-30T10:00:00.000Z');
let root: string;
let file: string;
const reply = { type: 'assistant', message: { content: 'Done.' } };
const feedback = { type: 'user', message: { role: 'user', content: 'Stop hook feedback:\nThe tests are red.' } };
const added = { type: 'attachment', attachment: { type: 'hook_additional_context', hookEvent: 'Stop' } };
const summary = (more: object = {}, at = ENDED + 100): object => ({ type: 'system', subtype: 'stop_hook_summary', timestamp: new Date(at).toISOString(), ...more });
const session = (...rows: object[]): void => writeFileSync(file, rows.map((row) => `${JSON.stringify(row)}\n`).join(''));

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'continued-'));
	file = path.join(root, 'own-1.jsonl');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('does not know while the stop hooks of this end still run', () => {
	expect(continued(file, ENDED)).toBeUndefined();
	session(reply);
	expect(continued(file, ENDED)).toBeUndefined();
	session(reply, feedback, summary({}, ENDED - 1), reply);
	expect(continued(file, ENDED)).toBeUndefined();
});

it('says that a turn goes on where a hook sent Claude Code back to work', () => {
	session(reply, feedback, summary());
	expect(continued(file, ENDED)).toBe(true);
	session(reply, added, summary());
	expect(continued(file, ENDED)).toBe(true);
});

it('says that a turn is over where no hook wants more or one ended it', () => {
	session(reply, summary());
	expect(continued(file, ENDED)).toBe(false);
	session(reply, feedback, reply, summary());
	expect(continued(file, ENDED)).toBe(false);
	session(reply, feedback, summary({ preventedContinuation: true }));
	expect(continued(file, ENDED)).toBe(false);
});

it('reads the end of a long session', () => {
	session({ type: 'user', message: { content: 'x'.repeat(2 * 1024 * 1024) } }, reply, feedback, summary());
	expect(continued(file, ENDED)).toBe(true);
});
