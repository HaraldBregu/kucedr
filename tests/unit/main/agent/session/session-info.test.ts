import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { init, archiveSession, categorizeSession, createSessionState, listSessions, moveSession, persist, pinSession, renameSession } from '../../../../../src/main/agent/session';
import { continueAsText } from '../../../../../src/main/agent/session/session_continue_as_text';
import { deleteAnonymousSessions } from '../../../../../src/main/agent/session/session_delete_anonymous_sessions';
import { isAnonymous } from '../../../../../src/main/agent/session/session_is_anonymous';
import { pendingModels } from '../../../../../src/main/agent/session/session_pending_models';
import { sessionModel } from '../../../../../src/main/agent/session/session_session_model';
import { sessionTerminal } from '../../../../../src/main/agent/session/session_terminal';
import { setAnonymous } from '../../../../../src/main/agent/session/session_set_anonymous';
import { setSessionModel } from '../../../../../src/main/agent/session/session_set_session_model';
import { setSessionTerminal } from '../../../../../src/main/agent/session/session_set_terminal';
import { sessionWorkspace } from '../../../../../src/main/agent/session/session_session_workspace';
import { sessionMemoryPath } from '../../../../../src/main/memory/session_path';
import { runRecords } from '../../../../../src/main/runs/records';
import { buildWorkspace } from '../../../../../src/main/workspaces/build';
import type { ScriptRun } from '../../../../../src/shared/run_types';

let data: string;
let root: string;
let id: string;
const info = (): Record<string, unknown> => JSON.parse(fs.readFileSync(path.join(root, id, 'info.json'), 'utf8'));
const damage = (): void => fs.writeFileSync(path.join(root, id, 'info.json'), '{"type":"main","wor');

function chat(message: string, sessionId = id, category: 'main' | 'voice' = 'main'): void {
	const workspace = buildWorkspace('default', data, path.join(data, 'workspace'));
	init(createSessionState(), { location: workspace.files, workspace }, { task: 'chat', message, sessionId }, category);
}

beforeEach(() => {
	data = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-session-info-')));
	root = path.join(data, 'sessions');
	id = randomUUID();
});
afterEach(() => {
	pendingModels.clear();
	fs.rmSync(data, { recursive: true, force: true });
});

it('keeps everything else known of a chat with each change to it', () => {
	setAnonymous(id, root, true);
	chat('Hello');
	renameSession(id, root, 'My chat');
	pinSession(id, root, true);
	archiveSession(id, root, true);
	categorizeSession(id, root, 'work');
	setSessionModel(id, root, { providerId: 'openai', modelId: 'gpt-5', harness: { id: 'claude' } });
	setSessionModel(id, root, { providerId: 'openai', modelId: 'gpt-4', harness: { id: 'claude' } }, 'lastModel');
	setSessionTerminal(id, root, { program: 'claude', resume: 'abc' });
	moveSession(id, root, 'project');
	expect(info()).toEqual({
		type: 'main',
		workspace: 'project',
		anonymous: true,
		autoTitle: 'Hello',
		title: 'My chat',
		pinned: true,
		archived: true,
		category: 'work',
		model: { providerId: 'openai', modelId: 'gpt-5', harness: { id: 'claude' } },
		lastModel: { providerId: 'openai', modelId: 'gpt-4' },
		terminal: { program: 'claude', resume: 'abc' },
	});
	categorizeSession(id, root, null);
	expect(info()).not.toHaveProperty('category');
	setAnonymous(id, root, false);
});

it.each<[string, () => void]>([
	['renamed', () => renameSession(id, root, 'New name')],
	['archived', () => archiveSession(id, root, true)],
	['moved', () => moveSession(id, root, 'default')],
	['categorized', () => categorizeSession(id, root, 'work')],
	['given a model', () => setSessionModel(id, root, { providerId: 'openai', modelId: 'gpt-5' })],
	['given a terminal', () => setSessionTerminal(id, root, { program: 'claude' })],
	['made anonymous no more', () => setAnonymous(id, root, false)],
])('keeps a chat whose record is damaged from automatic deletion when it is %s', (_name, change) => {
	chat('Hello');
	damage();
	change();
	expect(info().pinned).toBe(true);
	expect(listSessions(root)[0]).toMatchObject({ id, pinned: true });
});

it.each<[string, () => void]>([
	['rename', () => renameSession(id, root, 'x')],
	['pin', () => pinSession(id, root, true)],
	['archive', () => archiveSession(id, root, true)],
	['move', () => moveSession(id, root, 'project')],
])('does not %s a chat that is gone, and makes no folder for it', (_name, change) => {
	expect(change).toThrow('not found');
	categorizeSession(id, root, 'work');
	setSessionTerminal(id, root, { program: 'claude' });
	expect(fs.existsSync(path.join(root, id))).toBe(false);
});

it('finds the workspace of a chat again after it moved', () => {
	chat('Hello');
	expect(sessionWorkspace(root, id)).toBe('default');
	moveSession(id, root, 'project');
	expect(sessionWorkspace(root, id)).toBe('project');
	expect(sessionWorkspace(root, randomUUID())).toBe('default');
});

describe('the pick of what answers in a chat', () => {
	const pick = { providerId: 'openai', modelId: 'gpt-5' };

	it('waits for a new chat to be saved, and is not replaced by the model of its last reply', () => {
		expect(setSessionModel(id, root, pick)).toBe(false);
		pendingModels.set(id, pick);
		expect(setSessionModel(id, root, { ...pick, harness: { id: 'claude' } })).toBe(true);
		expect(setSessionModel(id, root, { providerId: 'x', modelId: 'y' }, 'lastModel')).toBe(true);
		expect(sessionModel(root, id)).toEqual({ ...pick, harness: { id: 'claude' } });
		chat('Hello');
		expect(info().model).toEqual({ ...pick, harness: { id: 'claude' } });
		expect(pendingModels.has(id)).toBe(false);
	});

	it('leaves a model that is no model and an agent that is no agent out', () => {
		chat('Hello');
		fs.writeFileSync(path.join(root, id, 'info.json'), JSON.stringify({ model: { providerId: 'openai', modelId: 5 } }));
		expect(sessionModel(root, id)).toBeUndefined();
		fs.writeFileSync(path.join(root, id, 'info.json'), JSON.stringify({ model: { ...pick, harness: 'claude' } }));
		expect(sessionModel(root, id)).toEqual(pick);
	});
});

describe('an anonymous chat', () => {
	it('is one from before its first message, and cannot become one afterwards', () => {
		setAnonymous(id, root, true);
		expect(isAnonymous(root, id)).toBe(true);
		chat('Secret');
		expect(info().anonymous).toBe(true);

		const other = randomUUID();
		chat('Known', other);
		expect(() => setAnonymous(other, root, true)).toThrow();
		expect(isAnonymous(root, other)).toBe(false);
		setAnonymous(id, root, false);
		expect(isAnonymous(root, id)).toBe(false);
	});

	it('is deleted with everything in it when the app starts, and no other chat is', () => {
		const other = randomUUID();
		setAnonymous(id, root, true);
		chat('Secret');
		chat('Known', other);
		const workspace = buildWorkspace('default', data, path.join(data, 'workspace'));
		fs.mkdirSync(workspace.memory, { recursive: true });
		for (const chatId of [id, other]) {
			fs.writeFileSync(sessionMemoryPath(workspace, chatId), '- Known');
			runRecords().set(chatId, { id: chatId, chatId, state: 'done', startedAt: '2026-12-01T00:00:00.000Z' } as ScriptRun);
		}
		deleteAnonymousSessions(workspace);
		expect(fs.readdirSync(root)).toEqual([other]);
		expect(fs.readdirSync(workspace.memory)).toEqual([path.basename(sessionMemoryPath(workspace, other))]);
		expect([id, other].map((chatId) => runRecords().has(chatId))).toEqual([false, true]);
		setAnonymous(id, root, false);
	});
});

it('reads which program a terminal chat runs, also from a record that kept only its session', () => {
	chat('Hello');
	expect(sessionTerminal(root, id)).toEqual({});
	setSessionTerminal(id, root, { program: 'claude', resume: 'abc' });
	expect(sessionTerminal(root, id)).toEqual({ program: 'claude', resume: 'abc' });
	fs.writeFileSync(path.join(root, id, 'info.json'), JSON.stringify({ terminal: 'old' }));
	expect(sessionTerminal(root, id)).toEqual({ resume: 'old' });
	fs.writeFileSync(path.join(root, id, 'info.json'), JSON.stringify({ terminal: { program: 'rm -rf /', resume: 4 } }));
	expect(sessionTerminal(root, id)).toEqual({});
});

it('goes on in writing with a voice chat and with no other one', () => {
	chat('Spoken', id, 'voice');
	expect(listSessions(root)).toEqual([]);
	expect(continueAsText(id, root)).toBe(true);
	expect(listSessions(root).map((session) => session.id)).toEqual([id]);
	expect(continueAsText(id, root)).toBe(false);
	expect(continueAsText(randomUUID(), root)).toBe(false);
});

it('names a chat after its first message again when that one is changed', () => {
	const workspace = buildWorkspace('default', data, path.join(data, 'workspace'));
	const state = createSessionState();
	init(state, { location: workspace.files, workspace }, { task: 'chat', message: '  Plan\n the   trip ', sessionId: id });
	expect(listSessions(root)[0].title).toBe('Plan the trip');
	state.messages[0] = { ...state.messages[0], content: 'Plan the party' };
	persist(state);
	expect(listSessions(root)[0].title).toBe('Plan the party');
	renameSession(id, root, ' Mine ');
	expect(listSessions(root)[0].title).toBe('Mine');
});
