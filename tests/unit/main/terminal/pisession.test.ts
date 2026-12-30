import { mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { piSession } from '../../../../src/main/terminal/pisession';

const ID = 'chat-12345678';
let root: string;
let here: string;
const kept = (name: string, cwd: string, minutes: number): string => {
	const file = path.join(root, 'agent', 'sessions', name, `2026-12-30_${ID}.jsonl`);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, `${JSON.stringify({ type: 'session', cwd })}\n{"type":"message"}\n`);
	const at = new Date(Date.now() - minutes * 60_000);
	utimesSync(file, at, at);
	return file;
};
const args = (): string[] => piSession(ID, here, { PI_CODING_AGENT_DIR: path.join(root, 'agent') });

beforeEach(() => {
	root = realpathSync(mkdtempSync(path.join(tmpdir(), 'pi-session-')));
	here = path.join(root, 'here');
	mkdirSync(here);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('opens the session of the chat, or starts it, in the folder it is in', () => {
	expect(args()).toEqual(['--session-id', ID]);
	kept('here', here, 5);
	expect(args()).toEqual(['--session-id', ID]);
});

it('takes the conversation along to another folder under the same id', () => {
	const file = kept('old', path.join(root, 'old'), 5);
	expect(args()).toEqual(['--fork', file, '--session-id', ID]);
});

it('goes on from the newest one where this folder has an older one of its own', () => {
	kept('here', here, 60);
	const newest = kept('old', path.join(root, 'old'), 5);
	expect(args()).toEqual(['--fork', newest]);
});

it('looks where the shell of the user says and starts anew from a file it cannot read', () => {
	const file = kept('old', path.join(root, 'old'), 5);
	expect(piSession(ID, here, { PI_CODING_AGENT_SESSION_DIR: path.join(root, 'agent', 'sessions', 'old') })).toEqual(['--fork', file, '--session-id', ID]);
	writeFileSync(file, 'not a session');
	expect(args()).toEqual(['--session-id', ID]);
});
