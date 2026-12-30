import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createSessionState, init, loadMessages, rateMessageBySessionId, updateUserMessageBySessionId, type SessionState } from '../../../../../src/main/agent/session';
import { SessionCoordinator } from '../../../../../src/main/agent/session/coordinator';
import { lastAsked } from '../../../../../src/main/agent/session/last_asked';
import { lastReply } from '../../../../../src/main/agent/session/last_reply';
import { dropThinking } from '../../../../../src/main/agent/session/session_drop_thinking';
import { toHistoryMessages } from '../../../../../src/main/agent/session/session_to_history_messages';
import { wentOn } from '../../../../../src/main/agent/session/went_on';
import type { Config, Message } from '../../../../../src/main/agent/types';
import { buildWorkspace } from '../../../../../src/main/workspaces/build';

let data: string;
let config: Config;
let id: string;
const folder = (): string => path.join(config.workspace.sessions, id);
const stored = (name = 'messages.json'): Message[] => JSON.parse(fs.readFileSync(path.join(folder(), name), 'utf8'));

function store(messages: Partial<Message>[]): void {
	fs.mkdirSync(folder(), { recursive: true });
	fs.writeFileSync(path.join(folder(), 'info.json'), JSON.stringify({ type: 'main' }));
	fs.writeFileSync(path.join(folder(), 'messages.json'), JSON.stringify(messages));
}

beforeEach(() => {
	data = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-session-history-')));
	const workspace = buildWorkspace('default', data, path.join(data, 'workspace'));
	config = { location: workspace.files, workspace };
	id = randomUUID();
});
afterEach(() => fs.rmSync(data, { recursive: true, force: true }));

describe('what a chat shows of its messages', () => {
	it('leaves out what the app wrote for the model and the search for tools', () => {
		expect(toHistoryMessages({ role: 'system', content: 'Today is Monday' } as Message)).toEqual([]);
		expect(toHistoryMessages({ role: 'user', content: [{ type: 'text', text: 'note', internal: true }] } as Message)).toEqual([]);
		const shown = toHistoryMessages({
			role: 'assistant',
			content: 'Done.',
			toolCalls: [
				{ id: '1', name: 'tool_search', args: {}, result: { content: 'found' } },
				{ id: '2', name: 'read', args: { path: 'a.txt' }, durationMs: 5, result: { content: 'text' } },
				{ id: '3', name: 'bash', args: {}, result: { content: 'Error: exit 1' } },
				{ id: '4', name: 'write', args: {} },
			],
		} as unknown as Message);
		expect(shown.map(({ role, content, status }) => [role, content, status])).toEqual([
			['assistant', 'Done.', undefined],
			['tool', 'text', 'ok'],
			['tool', 'Error: exit 1', 'error'],
		]);
		expect(shown[0].contentBlocks).toEqual([
			{ type: 'tool_use', toolUseId: '2', toolName: 'read', toolArgs: { path: 'a.txt' }, durationMs: 5 },
			{ type: 'tool_use', toolUseId: '3', toolName: 'bash', toolArgs: {} },
			{ type: 'tool_use', toolUseId: '4', toolName: 'write', toolArgs: {} },
		]);
	});

	it('names an attachment with its size and never hands its content on', () => {
		const [shown] = toHistoryMessages({
			role: 'user',
			content: [
				{ type: 'text', text: 'Look' },
				{ type: 'image', name: 'a.png', mimeType: 'image/png', base64: Buffer.from('12345').toString('base64') },
				{ type: 'document', name: 'b.pdf', mimeType: 'application/pdf', attachment: { id: 'x', bytes: 9 }, path: '/files/b.pdf' },
				{ type: 'text_file', name: 'c.txt', mimeType: 'text/plain', bytes: 3, text: 'abc' },
				{ type: 'provider_item', provider: 'anthropic', item: {} },
			],
		} as unknown as Message);
		expect(shown.contentBlocks).toEqual([
			{ type: 'text', text: 'Look' },
			{ type: 'attachment', kind: 'image', name: 'a.png', mimeType: 'image/png', bytes: 5 },
			{ type: 'attachment', kind: 'document', name: 'b.pdf', mimeType: 'application/pdf', bytes: 9, path: '/files/b.pdf' },
			{ type: 'attachment', kind: 'text', name: 'c.txt', mimeType: 'text/plain', bytes: 3 },
		]);
	});
});

describe('a rating', () => {
	const talk: Partial<Message>[] = [
		{ role: 'user', content: 'One' },
		{ role: 'assistant', content: 'First', runId: 'a' },
		{ role: 'user', content: 'Two' },
		{ role: 'assistant', content: 'Reading', runId: 'b' },
		{ role: 'assistant', content: 'Second', runId: 'b' },
	];

	it('goes to the last words of its answer and is taken back again', () => {
		store(talk);
		expect(rateMessageBySessionId(id, config.workspace.sessions, 'b', 'bad')).toBe(true);
		expect(stored().map(({ rating }) => rating)).toEqual([undefined, undefined, undefined, undefined, 'bad']);
		expect(rateMessageBySessionId(id, config.workspace.sessions, 'b', null)).toBe(true);
		expect(stored()).toEqual(talk);
		expect(rateMessageBySessionId(id, config.workspace.sessions, 'none', 'good')).toBe(false);
	});

	it('is kept also when the transcript is damaged, over the last good copy of it', () => {
		store(talk);
		rateMessageBySessionId(id, config.workspace.sessions, 'a', 'good');
		fs.writeFileSync(path.join(folder(), 'messages.json'), '[{"role"');
		expect(rateMessageBySessionId(id, config.workspace.sessions, 'b', 'good')).toBe(true);
		expect(stored().map(({ content }) => content)).toEqual(talk.map(({ content }) => content));
	});
});

it('changes a message counted from the last one, past what only the model saw, and keeps its attachments', () => {
	store([
		{ role: 'user', content: [{ type: 'text', text: 'Old' }, { type: 'image', name: 'a.png', mimeType: 'image/png', base64: 'AA==' }] as never },
		{ role: 'assistant', content: 'Reply' },
		{ role: 'user', content: 'Last' },
		{ role: 'user', content: [{ type: 'text', text: 'note', internal: true }] as never },
	]);
	const coordinator = new SessionCoordinator();
	const lease = coordinator.open(path.join(folder(), 'messages.json'), []);
	expect(updateUserMessageBySessionId(id, config.workspace.sessions, 5, 'New', coordinator)).toBe(false);
	expect(lease.active).toBe(true);
	expect(updateUserMessageBySessionId(id, config.workspace.sessions, 1, 'New', coordinator)).toBe(true);
	expect(lease.active).toBe(false);
	expect(stored()).toMatchObject([{ role: 'user', content: [{ type: 'text', text: 'New' }, { type: 'image', name: 'a.png' }] }]);
	expect(JSON.parse(fs.readFileSync(path.join(folder(), 'info.json'), 'utf8')).autoTitle).toBe('New');
});

it('drops the thinking of a model that no longer accepts it and nothing else', () => {
	const state: SessionState = createSessionState();
	init(state, config, { task: 'chat', message: 'Hi', sessionId: id });
	expect(dropThinking(state)).toBe(false);
	state.messages.push({
		role: 'assistant',
		content: [{ type: 'provider_item', provider: 'anthropic', item: 'thought' }, { type: 'text', text: 'Hello' }, { type: 'provider_item', provider: 'openai', item: 'x' }],
	} as never);
	expect(dropThinking(state)).toBe(true);
	expect(stored()[1].content).toEqual([{ type: 'text', text: 'Hello' }, { type: 'provider_item', provider: 'openai', item: 'x' }]);
	expect(stored()[0].content).toBe('Hi');
});

describe('a report that was given to a chat', () => {
	const report = { role: 'system', content: 'Report 7: done', createdAtMs: 200 };
	it.each<[string, unknown[], boolean]>([
		['was answered', [report, { role: 'assistant', content: 'Good.' }], true],
		['was followed by the user', [report, { role: 'user', content: 'Thanks' }], true],
		['led to a tool call only', [report, { role: 'assistant', content: '', toolCalls: [{ id: 't', name: 'read', args: {} }] }], false],
		['was never answered', [{ role: 'assistant', content: 'Before' }, report], false],
		['is an older one with the same words', [{ ...report, createdAtMs: 50 }, { role: 'assistant', content: 'Good.' }], false],
		['is not in the chat', [{ role: 'user', content: 'Report 7: done', createdAtMs: 200 }, { role: 'assistant', content: 'Good.' }], false],
	])('%s', (_name, messages, answered) => {
		store(messages as Message[]);
		expect(wentOn(config.workspace.sessions, id, 'Report 7', 100)).toBe(answered);
	});
});

it('reads the last answer and the last message of a chat, and nothing of one that is gone', () => {
	store([
		{ role: 'user', content: 'Task' },
		{ role: 'assistant', content: 'x'.repeat(5000) },
		{ role: 'system', content: '[auto] go on' },
	]);
	const { sessions } = config.workspace;
	expect(lastReply(sessions, id)).toBe('x'.repeat(1500));
	expect(lastAsked(sessions, id, [])).toBe('[auto] go on');
	expect(lastAsked(sessions, id, ['[auto]'])).toBe('Task');
	expect(lastReply(sessions, randomUUID())).toBe('');
	expect(lastAsked(sessions, randomUUID(), [])).toBeUndefined();
});

it('puts a note in place of an attachment that is missing, changed or no attachment', () => {
	const state = createSessionState();
	init(state, config, { task: 'chat', message: 'Look', sessionId: id, files: [{ type: 'image', name: 'a.png', mimeType: 'image/png', bytes: 5, base64: Buffer.from('12345').toString('base64') }] as never });
	const blob = path.join(folder(), 'attachments', fs.readdirSync(path.join(folder(), 'attachments'))[0]);
	const block = (): unknown => (loadMessages(config, id)[0].content as unknown[])[1];
	expect(block()).toMatchObject({ type: 'image', base64: Buffer.from('12345').toString('base64') });
	fs.writeFileSync(blob, '54321');
	expect(block()).toEqual({ type: 'text', text: '[corrupt attachment payload omitted]' });
	fs.rmSync(blob);
	expect(block()).toEqual({ type: 'text', text: '[missing attachment payload omitted]' });
	store([{ role: 'user', content: [{ type: 'text', text: 'Look' }, { type: 'image', attachment: { id: '../../info.json', bytes: 5 } }] as never }]);
	expect(block()).toEqual({ type: 'text', text: '[invalid attachment metadata omitted]' });
});
