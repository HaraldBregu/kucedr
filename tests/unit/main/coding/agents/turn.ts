import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { HarnessEvent } from '../../../../../src/main/coding/harness/types';
import type { HostIO, HostRun } from '../../../../../src/main/coding/host/protocol';

export function turn(more: Partial<HostRun> = {}) {
	const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'agent-turn-')));
	const cwd = path.join(root, 'project');
	const home = path.join(root, 'home');
	mkdirSync(cwd);
	mkdirSync(home);
	const stop = new AbortController();
	const events: HarnessEvent[] = [];
	const sessions: string[] = [];
	const steering: ((text: string) => boolean)[] = [];
	const io = {
		signal: stop.signal,
		emit: (event: HarnessEvent) => void events.push(event),
		auth: jest.fn(),
		saveSession: (id: string) => void sessions.push(id),
		approve: jest.fn(async (_toolName: string, _input: unknown) => true),
		ask: jest.fn(async (_request: object): Promise<{ approved: boolean; answers?: Record<string, string> }> => ({ approved: false })),
		onSteer: (listener: (text: string) => boolean) => void steering.push(listener),
		reap: jest.fn(async () => undefined),
	} satisfies HostIO;
	const run: HostRun = {
		type: 'run',
		entry: 'agent',
		cwd,
		home,
		input: 'Fix it',
		readOnly: false,
		fullAccess: false,
		thinking: 'medium',
		env: {},
		hidden: [path.join(root, 'keys')],
		...more,
	};
	return {
		root,
		cwd,
		home,
		run,
		io,
		stop,
		events,
		sessions,
		steer: (text: string): boolean => steering.some((listener) => listener(text)),
		said: (): string => events.map((event) => (event.type === 'text-delta' ? event.delta : '')).join(''),
		clean: () => rmSync(root, { recursive: true, force: true }),
	};
}

export const until = async (done: () => boolean): Promise<void> => {
	for (let tries = 0; !done() && tries < 400; tries += 1) await new Promise((resolve) => setTimeout(resolve, 5));
	expect(done()).toBe(true);
};
