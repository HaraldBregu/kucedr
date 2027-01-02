import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { safeStorage } from 'electron';
import type { Bot, BotInput, BotTask, BotTaskInput } from '../../../../src/shared/bot';
import { checkBot } from '../../../../src/main/bots/check';
import { botStore } from '../../../../src/main/bots/store';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { withinWorkspace } from '../../../../src/main/workspaces/within';

const root = process.env.KUCEDR_E2E_DATA_ROOT;
const AVATAR = { from: '#112233', to: '#445566', angle: 90, shadow: 'none' as const };
let folder: string;

const input = (more: Partial<BotInput> = {}): BotInput => ({ name: 'Engel', description: 'Researches markets.', avatar: AVATAR, ...more });
const bot = (id: string, more: Partial<Bot> = {}): Bot => ({ ...input({ name: id }), id, createdAt: '2026-01-01T00:00:00.000Z', ...more }) as Bot;
const checked = (task: BotTaskInput, more: Partial<BotInput> = {}): BotTask => checkBot(input({ tasks: [task], ...more })).tasks![0];

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-check-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	mkdirSync(path.join(folder, 'data', 'workspace', 'inbox'), { recursive: true });
	mkdirSync(path.join(folder, 'work', 'inbox'), { recursive: true });
	botStore().set('bots', []);
});

afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

describe('a bot', () => {
	it('is saved trimmed, with only the fields a bot has', () => {
		const saved = checkBot({ ...input({ name: ' Engel ', detail: ' Researcher ', avatar: { ...AVATAR, angle: 450 }, tools: ['read', 'nothing'], skills: ['a', 'a'], online: true }), id: 'mine', workspace: 'other', runs: [], status: {} } as never);
		expect(saved).toEqual({ name: 'Engel', detail: 'Researcher', description: 'Researches markets.', avatar: { ...AVATAR, angle: 90 }, tools: ['read', 'bot_list', 'bot_show', 'bot_send', 'bot_answer', 'bot_status', 'bot_stop'], skills: ['a'], online: true });
	});

	it('that talks through a voice model keeps no chat model', () => {
		expect(checkBot(input({ voice: { providerId: 'openai', modelId: 'realtime' }, model: { providerId: 'openai', modelId: 'gpt' }, effort: 'high' }))).toEqual(expect.not.objectContaining({ model: expect.anything() }));
	});

	it.each<[string, Partial<BotInput>, string]>([
		['no name', { name: ' ' }, 'A bot needs a name of at most 60 characters.'],
		['a long name', { name: 'x'.repeat(61) }, 'A bot needs a name of at most 60 characters.'],
		['a long description', { description: 'x'.repeat(20_001) }, 'What the bot does must be at most 20,000 characters.'],
		['an avatar that is no colour', { avatar: { ...AVATAR, from: 'red;background:url(x)' } }, 'Invalid bot avatar.'],
		['an avatar image that is a path', { avatar: { ...AVATAR, image: '../secret' } }, 'Invalid bot avatar.'],
		['a voice model that is no text', { voice: { providerId: 1, modelId: 'realtime' } as never }, 'Invalid bot voice model.'],
		['tools that are no list', { tools: 'read' as never }, 'Invalid bot tools.'],
		['MCP tools that are no list', { mcp: [1] as never }, 'Invalid bot MCP tools.'],
		['a folder that is not there', { folder: '/nowhere/at/all' }, "A bot's folder must be the absolute path of an existing folder."],
		['a folder that is relative', { folder: 'inbox' }, "A bot's folder must be the absolute path of an existing folder."],
		['twenty-one background tasks', { tasks: Array.from({ length: 21 }, () => ({ text: 'x' })) }, 'A bot can have at most 20 background tasks.'],
		['two tasks with one id', { tasks: [{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }] }, 'Invalid background tasks.'],
	])('with %s is refused', (_name, more, message) => {
		expect(() => checkBot(input(more))).toThrow(message);
	});

	it('may not work in the home folder, in the data of the app or in another workspace', () => {
		const other = path.join(folder, 'other');
		mkdirSync(path.join(other, 'deep'), { recursive: true });
		mkdirSync(path.join(folder, 'shops', 'shop'), { recursive: true });
		createWorkspace(other);
		createWorkspace(path.join(folder, 'shops', 'shop'));
		for (const forbidden of [os.homedir(), path.dirname(os.homedir()), other, path.join(other, 'deep'), folder, path.join(folder, 'shops')]) expect(() => checkBot(input({ folder: forbidden }))).toThrow(`A bot cannot work in ${realpathSync(forbidden)}`);
		expect(checkBot(input({ folder: path.join(folder, 'work') })).folder).toBe(path.join(folder, 'work'));
	});

	it('keeps the folder a link leads to, not the link', () => {
		symlinkSync(path.join(folder, 'work'), path.join(folder, 'link'));
		expect(checkBot(input({ folder: path.join(folder, 'link') })).folder).toBe(path.join(folder, 'work'));
	});
});

describe('a background task', () => {
	it('gets an id, and the time its schedule was set', () => {
		const task = checked({ text: ' Look at the news ', trigger: { kind: 'schedule', cron: '0  9 * * *' } });
		expect(task).toEqual({ id: expect.any(String), text: 'Look at the news', trigger: { kind: 'schedule', cron: '0 9 * * *', since: expect.any(String) } });
		botStore().set('bots', [bot('one', { tasks: [{ ...task, trigger: { kind: 'schedule', cron: '0 9 * * *', since: '2026-01-01T00:00:00.000Z' } }] })]);
		expect(checked(task).trigger).toMatchObject({ since: '2026-01-01T00:00:00.000Z' });
		expect(checked({ ...task, trigger: { kind: 'schedule', cron: '0 10 * * *' } }).trigger).not.toMatchObject({ since: '2026-01-01T00:00:00.000Z' });
	});

	it.each<[string, BotTaskInput, string]>([
		['no text', { text: ' ' }, 'A background task needs a description of at most 4,000 characters.'],
		['a long text', { text: 'x'.repeat(4001) }, 'A background task needs a description of at most 4,000 characters.'],
		['no time', { text: 'x', trigger: { kind: 'schedule', cron: '' } }, 'A scheduled background task needs a cron expression.'],
		['a time every minute', { text: 'x', trigger: { kind: 'schedule', cron: '* * * * *' } }, 'A task can run at most once every 5 minutes.'],
		['a page that is a file', { text: 'x', trigger: { kind: 'page', url: 'file:///etc/passwd', minutes: 5 } }, 'A web page task needs an address that starts with http:// or https://'],
		['a page read every minute', { text: 'x', trigger: { kind: 'page', url: 'https://example.com', minutes: 1 } }, 'A web page task needs an address that starts with http:// or https://'],
		['a page read less than once a day', { text: 'x', trigger: { kind: 'page', url: 'https://example.com', minutes: 1441 } }, 'A web page task needs an address that starts with http:// or https://'],
		['a command to wait for without the end of a command', { text: 'x', trigger: { kind: 'event', outcome: 'done', command: 'npm test' } }, 'Invalid background task trigger.'],
		['a bot that is not there to wait for', { text: 'x', trigger: { kind: 'event', bot: 'Ghost' } }, 'The bot to wait for was not found in this workspace.'],
		['a task that is not there to wait for', { text: 'x', trigger: { kind: 'task', task: 'ghost', on: 'end' } }, 'The background task to wait for was not found in this workspace.'],
		['itself to wait for', { id: 'a', text: 'x', trigger: { kind: 'task', task: 'a', on: 'end' } }, 'A background task cannot wait for itself.'],
		['its own place to wait for', { text: 'x', trigger: { kind: 'task', task: '1', on: 'end' } }, 'A background task cannot wait for itself.'],
		['a folder outside the workspace', { text: 'x', trigger: { kind: 'files', folder: '../..' } }, 'The trigger folder must be inside'],
		['a folder that is not there', { text: 'x', trigger: { kind: 'files', folder: 'gone' } }, 'The trigger folder was not found in'],
		['a signal no computer gives', { text: 'x', trigger: { kind: 'device', on: 'boot' as never } }, 'Invalid background task trigger.'],
		['a trigger nobody knows', { text: 'x', trigger: { kind: 'magic' } as never }, 'Invalid background task trigger.'],
		['a coding agent nobody knows', { text: 'x', harness: { id: 'ghost' } }, "A background task's coding agent must be one of"],
		['a model and a coding agent', { text: 'x', harness: { id: 'claude' }, model: { providerId: 'a', modelId: 'b' } }, 'A background task runs on a model or on a coding agent, not both.'],
		['an effort without a model', { text: 'x', effort: 'high' }, "A background task's effort goes with a model of its own"],
	])('with %s is refused', (_name, task, message) => {
		expect(() => checked(task)).toThrow(message);
	});

	it('keeps the secret of its web address, and takes none from outside', () => {
		const mine = Buffer.from('mine').toString('base64');
		const made = checked({ id: 'hook', text: 'Deploy', trigger: { kind: 'webhook' }, hook: mine });
		expect(made.hook).toEqual(expect.any(String));
		expect(made.hook).not.toBe(mine);
		botStore().set('bots', [bot('one', { tasks: [made] })]);
		expect(checked({ id: 'hook', text: 'Deploy', trigger: { kind: 'webhook' }, hook: mine }).hook).toBe(made.hook);
		expect(checked({ id: 'hook', text: 'Deploy', trigger: { kind: 'start' } })).not.toHaveProperty('hook');
		jest.mocked(safeStorage.decryptString).mockImplementationOnce(() => {
			throw new Error('sealed by another user of the computer');
		});
		expect(checked({ id: 'hook', text: 'Deploy', trigger: { kind: 'webhook' } }).hook).not.toBe(made.hook);
	});

	it('is not paused by what is sent, only by the user', () => {
		expect(checked({ text: 'x', trigger: { kind: 'start' }, paused: true })).not.toHaveProperty('paused');
	});

	it('waits for a bot by its name, only in its own workspace', () => {
		mkdirSync(path.join(folder, 'shop'));
		const { id } = createWorkspace(path.join(folder, 'shop'));
		botStore().set('bots', [bot('ada', { name: 'Ada' }), bot('eve', { name: 'Eve', workspace: id })]);
		expect(checked({ text: 'x', trigger: { kind: 'event', bot: 'ADA', outcome: 'failed' } }).trigger).toEqual({ kind: 'event', bot: 'ada', outcome: 'failed' });
		expect(() => checked({ text: 'x', trigger: { kind: 'event', bot: 'Eve' } })).toThrow('The bot to wait for was not found in this workspace.');
		expect(withinWorkspace(id, () => checked({ text: 'x', trigger: { kind: 'event', bot: 'Eve' } })).trigger).toEqual({ kind: 'event', bot: 'eve' });
	});

	it('waits for another one of the same list by its place', () => {
		const [first, second] = checkBot(input({ tasks: [{ text: 'First' }, { text: 'Second', trigger: { kind: 'task', task: '1', on: 'end' } }] })).tasks!;
		expect(second.trigger).toEqual({ kind: 'task', task: first.id, on: 'end' });
	});

	it('watches a folder relative to the one the bot works in', () => {
		expect(checked({ text: 'x', trigger: { kind: 'files', folder: 'inbox' } }).trigger).toEqual({ kind: 'files', folder: 'inbox' });
		expect(checked({ text: 'x', trigger: { kind: 'files', folder: path.join(folder, 'work', 'inbox') } }, { folder: path.join(folder, 'work') }).trigger).toEqual({ kind: 'files', folder: 'inbox' });
	});

	it('watches a folder that the new folder of its bot holds too', () => {
		mkdirSync(path.join(folder, 'empty'));
		const watch = checked({ id: 'watch', text: 'x', trigger: { kind: 'files', folder: 'inbox' } });
		botStore().set('bots', [bot('one', { tasks: [watch] })]);
		expect(() => checked(watch, { folder: path.join(folder, 'empty') })).toThrow('The trigger folder was not found in');
	});

	it('runs with only the settings its coding agent or model takes', () => {
		expect(checked({ text: 'x', harness: { id: 'claude', effort: 'high', toolMode: 'auto', plan: true } as never })).toEqual({ id: expect.any(String), text: 'x', harness: { id: 'claude', effort: 'high', toolMode: 'auto' } });
		expect(checked({ text: 'x', model: { providerId: 'a', modelId: 'b' }, effort: 'low' })).toEqual({ id: expect.any(String), text: 'x', model: { providerId: 'a', modelId: 'b' }, effort: 'low' });
	});
});
