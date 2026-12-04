import { realpathSync, mkdtempSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

jest.mock('../../../../src/main/coding/harnesses', () => ({
	codingHarnesses: () => [{
		info: { id: 'codex', name: 'Codex', provider: { id: 'openai-codex', name: 'OpenAI Codex' } },
		model: { authentication: 'oauth2', metadata: { harness: { instructionFiles: ['AGENTS.md'] } } },
		credentialKey: 'codex:openai',
	}],
}));

import { Coding } from '../../../../src/main/coding/coding';
import { CoderSessions } from '../../../../src/main/coding/sessions';
import { CodingSessions } from '../../../../src/main/coding/background';
import type { HarnessContext } from '../../../../src/main/coding/harness/types';
import type { CodingProjectStore } from '../../../../src/main/coding/projects';
import type { CodingStore } from '../../../../src/main/coding/store';

const settings = { runtime: 'codex', providerId: 'openai-codex', modelId: 'm', thinkingLevel: 'medium', toolMode: 'coding' } as const;

it('runs coding sessions in the background', async () => {
	const directory = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'coder-bg-')));
	const folder = path.join(directory, 'project');
	mkdirSync(folder);
	const project = { id: 'project', name: 'P', directory: folder, available: true, kind: 'external' as const, createdAt: '', lastOpenedAt: '' };
	let release!: () => void;
	const contexts: HarnessContext[] = [];
	const coding = new Coding({
		store: { get: () => settings, set: jest.fn() } as unknown as CodingStore,
		projects: { get: (id: string) => (id === 'project' ? project : undefined), list: () => [project], add: () => project, touch: jest.fn() } as unknown as CodingProjectStore,
		credentials: { get: () => undefined, set: jest.fn() },
		sessions: new CoderSessions(path.join(directory, 'coder', 'sessions', 'records')),
		harnesses: {
			codex: {
				listModels: async () => ({ providers: [] }),
				run: async (input, context) => {
					contexts.push(context);
					context.emit({ type: 'command-start', commandId: 'c', command: 'npm test' });
					const approval = await context.approve({ toolName: 'commandExecution', input: { command: 'npm install' } });
					const answer = await context.approve({ toolName: 'request_user_input', input: {}, kind: 'input', questions: [{ id: 'q', question: 'Which branch?' }] });
					context.emit({ type: 'tool-end', toolCallId: 'f', toolName: 'fileChange', isError: false, paths: [path.join(folder, 'src/app.ts')] });
					context.emit({ type: 'text-delta', delta: `done: ${input}; ${approval.approved}; ${answer.approved}` });
					await new Promise<void>((resolve, reject) => {
						release = resolve;
						context.signal.addEventListener('abort', () => reject(new Error('cancelled')));
					});
					return 'ok';
				},
			},
		},
	});
	const sessions = new CodingSessions(coding);

	const started = await sessions.start('chat-a', { folder, task: 'fix it' });
	expect(started.status).toBe('running');
	expect(started.folder).toBe(folder);
	await new Promise((resolve) => setTimeout(resolve, 10));

	await expect(sessions.start('chat-b', { folder, task: 'other' })).rejects.toThrow(/already running/);
	expect(() => sessions.list('chat-b')).not.toThrow();
	expect(sessions.list('chat-b')).toEqual([]);
	await expect(sessions.status('chat-b', started.session, false)).rejects.toThrow(/not found/);

	const running = await sessions.status('chat-a', started.session, false);
	expect(running).toMatchObject({
		status: 'running',
		changedFiles: ['src/app.ts'],
		declined: ['commandExecution: npm install'],
		questions: ['Which branch?'],
		text: 'done: fix it; false; false',
	});
	expect(running.events).toEqual(['ran npm test', 'changed src/app.ts']);
	expect((await sessions.status('chat-a', started.session, false)).events).toEqual([]);
	await expect(sessions.send('chat-a', started.session, 'more')).rejects.toThrow(/Stop the session first/);

	const waiting = sessions.status('chat-a', started.session, true);
	release();
	expect((await waiting).status).toBe('idle');

	const next = await sessions.send('chat-a', started.session, 'again');
	expect(next).toMatchObject({ status: 'running', session: started.session });
	expect(contexts[1].nativeSessionId).toBeUndefined();
	sessions.stop('chat-a', started.session);
	await new Promise((resolve) => setTimeout(resolve, 10));
	expect((await sessions.status('chat-a', started.session, false)).status).toBe('cancelled');

	const review = await sessions.start('chat-a', { folder, task: 'look', review: true });
	expect(contexts[2].settings.toolMode).toBe('read-only');
	sessions.stopChat('chat-a');
	expect(sessions.list('chat-a')).toEqual([]);
	expect(review.status).toBe('running');

	await expect(sessions.start('chat-a', { folder: os.homedir(), task: 'x' })).rejects.toThrow(/home folder/);
});
