import { appendFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CoderSessions } from '../../../../src/main/coding/sessions';
import type { CodingSettings } from '../../../../src/shared/coding_types';

const settings: CodingSettings = {
	runtime: 'codex', providerId: 'openai', modelId: 'model', thinkingLevel: 'medium', toolMode: 'coding',
};

it('keeps session metadata and journals in their workspace across restarts and deletes both', () => {
	const root = mkdtempSync(path.join(os.tmpdir(), 'coder-sessions-'));
	const records = path.join(root, 'sessions', 'records');
	const sessions = new CoderSessions(records);
	const session = sessions.create('workspace-1', root, settings, 'Task');
	const directory = path.join(root, 'workspaces', 'workspace-1', 'sessions');
	sessions.append(session.id, { type: 'prompt', runId: 'run-1', input: 'Hello', mode: 'agent' });
	expect(existsSync(path.join(directory, session.id + '.json'))).toBe(true);
	expect(existsSync(path.join(directory, session.id + '.jsonl'))).toBe(true);
	const reloaded = new CoderSessions(records);
	expect(reloaded.list('workspace-1')).toEqual([session]);
	expect(reloaded.snapshot(session).blocks[0]).toMatchObject({ type: 'message', content: 'Hello' });
	expect(reloaded.list('workspace-2')).toEqual([]);
	expect(reloaded.delete(session.id)).toBe(true);
	expect(existsSync(path.join(directory, session.id + '.json'))).toBe(false);
	expect(existsSync(path.join(directory, session.id + '.jsonl'))).toBe(false);
});

it('continues reading and updating legacy session files without relocating them', () => {
	const root = mkdtempSync(path.join(os.tmpdir(), 'coder-sessions-'));
	const records = path.join(root, 'sessions', 'records');
	mkdirSync(records, { recursive: true });
	const session = {
		id: 'legacy', projectId: 'workspace-1', runtime: 'codex', workingDirectory: root,
		settings, title: 'Old task', createdAt: '2026-01-01', updatedAt: '2026-01-01', messageCount: 0,
	};
	writeFileSync(path.join(records, 'legacy.json'), JSON.stringify(session));
	const sessions = new CoderSessions(records);
	const loaded = sessions.read('legacy');
	expect(loaded).toEqual(session);
	sessions.save({ ...loaded!, title: 'Updated task' });
	expect(new CoderSessions(records).list('workspace-1')[0].title).toBe('Updated task');
	expect(existsSync(path.join(records, 'legacy.json'))).toBe(true);
	expect(existsSync(path.join(root, 'workspaces', 'workspace-1', 'sessions', 'legacy.json'))).toBe(false);
});

const context = { runId: 'run-1', projectId: 'workspace-1', sessionId: 'x' };
const opened = () => {
	const root = mkdtempSync(path.join(os.tmpdir(), 'coder-sessions-'));
	const sessions = new CoderSessions(path.join(root, 'sessions', 'records'));
	const session = sessions.create('workspace-1', root, settings, 'Task');
	const log = path.join(root, 'workspaces', 'workspace-1', 'sessions', `${session.id}.jsonl`);
	return { sessions, session, log };
};

it('shows what a turn did from its record: commands, tools and answers, those cut off as failed', () => {
	const { sessions, session } = opened();
	const add = (event: object): void => sessions.append(session.id, { ...context, ...event } as never);
	add({ type: 'prompt', input: 'Fix it', mode: 'agent' });
	add({ type: 'text-delta', delta: 'On ' });
	add({ type: 'text-delta', delta: 'it.' });
	add({ type: 'command-start', commandId: 'a', command: 'npm test' });
	add({ type: 'command-start', commandId: 'b', command: 'npm run lint' });
	add({ type: 'command-output', commandId: 'a', delta: 'red' });
	add({ type: 'command-output', commandId: 'b', delta: 'clean' });
	add({ type: 'command-end', commandId: 'b', exitCode: 0, truncated: false });
	add({ type: 'command-end', commandId: 'a', exitCode: 1, truncated: true });
	add({ type: 'interaction', requestId: 'q1', toolName: 'Edit', input: { path: 'a' } });
	add({ type: 'interaction-resolved', requestId: 'q1', approved: true });
	add({ type: 'interaction', requestId: 'q2', toolName: 'Edit', input: { path: 'b' } });
	add({ type: 'tool-start', toolCallId: 't1', toolName: 'Edit' });
	add({ type: 'tool-end', toolCallId: 't1', toolName: 'Edit', isError: false });
	add({ type: 'tool-start', toolCallId: 't2', toolName: 'Edit' });
	add({ type: 'text-delta', delta: 'Done.' });
	const { blocks, session: shown } = sessions.snapshot(session);
	expect(blocks.map(({ id: _id, timestamp: _timestamp, ...block }) => block)).toEqual([
		{ type: 'message', role: 'user', content: 'Fix it' },
		{ type: 'message', role: 'assistant', content: 'On it.' },
		{ type: 'command', command: 'npm test', output: 'red', status: 'failed', truncated: true, exitCode: 1 },
		{ type: 'command', command: 'npm run lint', output: 'clean', status: 'succeeded', truncated: false, exitCode: 0 },
		{ type: 'interaction', toolName: 'Edit', input: { path: 'a' }, status: 'approved' },
		{ type: 'interaction', toolName: 'Edit', input: { path: 'b' }, status: 'cancelled' },
		{ type: 'tool', toolName: 'Edit', status: 'succeeded' },
		{ type: 'tool', toolName: 'Edit', status: 'failed' },
		{ type: 'message', role: 'assistant', content: 'Done.' },
	]);
	expect(shown.messageCount).toBe(3);
});

it('reads a record whose last line was cut off', () => {
	const { sessions, session, log } = opened();
	sessions.append(session.id, { type: 'prompt', runId: 'run-1', input: 'Hello', mode: 'agent' });
	appendFileSync(log, '{"event":{"type":"text-de');
	expect(sessions.snapshot(session).blocks).toHaveLength(1);
});

it('reads on from a record that goes on after a cut line', () => {
	const { sessions, session, log } = opened();
	sessions.append(session.id, { type: 'prompt', runId: 'run-1', input: 'Hello', mode: 'agent' });
	appendFileSync(log, '{"event":{"type":"text-de');
	sessions.append(session.id, { type: 'prompt', runId: 'run-2', input: 'Again', mode: 'agent' });
	expect(sessions.snapshot(session).blocks[0]).toMatchObject({ content: 'Hello' });
});

it('refuses an id that leaves its folder', () => {
	const { sessions } = opened();
	for (const id of ['../secret', 'a/b', '', 'a.b']) {
		expect(() => sessions.read(id)).toThrow('Invalid');
		expect(() => sessions.list(id)).toThrow('Invalid');
	}
});
