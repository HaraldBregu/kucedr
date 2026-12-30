import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Bot, BotTask } from '../../../../src/shared/bot';
import { copyBot } from '../../../../src/main/bots/copy';
import { botMemory } from '../../../../src/main/bots/memory';
import { moveBot } from '../../../../src/main/bots/move';
import { removeBot } from '../../../../src/main/bots/remove';
import { botStore } from '../../../../src/main/bots/store';
import { memories } from '../../../../src/main/memory/all';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { readWorkspaces } from '../../../../src/main/workspaces/read';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';

const root = process.env.KUCEDR_E2E_DATA_ROOT;
const AVATAR = { from: '#112233', to: '#445566', angle: 90, shadow: 'none' as const };
let folder: string;
let shop: string;

const bot = (id: string, more: Partial<Bot> = {}): Bot => ({ id, name: id, description: '', avatar: AVATAR, createdAt: '2026-01-01T00:00:00.000Z', ...more }) as Bot;
const stored = (id: string): Bot => botStore().get('bots').find((item) => item.id === id)!;
const memory = (workspace: string, id: string): string => botMemory(resolveWorkspace(workspace), id).memory;
const remember = (workspace: string, id: string, text: string): void => {
	mkdirSync(memory(workspace, id), { recursive: true });
	writeFileSync(path.join(memory(workspace, id), 'fact.md'), text);
};
const waits = (more: Partial<BotTask>): BotTask => ({ id: 'wait', text: 'Wait', ...more });

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-move-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	mkdirSync(path.join(folder, 'data', 'workspace', 'inbox'), { recursive: true });
	mkdirSync(path.join(folder, 'shop'));
	shop = createWorkspace(path.join(folder, 'shop')).id;
});

afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

describe('a move', () => {
	it('into a sealed workspace takes the memory along and keeps what lay there before', async () => {
		writeWorkspaces(readWorkspaces().map((record) => ({ ...record, sealed: true })));
		botStore().set('bots', [bot('one')]);
		remember('default', 'one', 'Mine');
		remember(shop, 'one', 'Older');
		const stop = jest.fn(async () => undefined);
		memories.set(memory('default', 'one'), { stop } as never);
		await moveBot('one', shop);
		expect(stop).toHaveBeenCalledTimes(1);
		expect(memories.size).toBe(0);
		expect(stored('one').workspace).toBe(shop);
		expect(existsSync(memory('default', 'one'))).toBe(false);
		expect(readFileSync(path.join(memory(shop, 'one'), 'fact.md'), 'utf8')).toBe('Mine');
		expect(memory(shop, 'one')).not.toBe(memory('default', 'one'));
		const earlier = readdirSync(memory(shop, 'one')).find((name) => name.startsWith('earlier-'))!;
		expect(readFileSync(path.join(memory(shop, 'one'), earlier, 'fact.md'), 'utf8')).toBe('Older');
	});

	it('is refused while the bot works, and for one that is not there', async () => {
		botStore().set('bots', [bot('one', { status: { session: 's', kind: 'chat', task: 'x', since: '' } })]);
		await expect(moveBot('one', shop)).rejects.toThrow('The bot is working. Move it when it is done.');
		await expect(moveBot('gone', shop)).rejects.toThrow('Bot not found.');
		expect(stored('one')).not.toHaveProperty('workspace');
	});

	it('takes the start from tasks that waited for a bot or task of the workspace left behind, on both sides', async () => {
		botStore().set('bots', [
			bot('one', { tasks: [waits({ id: 'a', trigger: { kind: 'event', bot: 'two' } }), waits({ id: 'b', trigger: { kind: 'task', task: 'theirs', on: 'end' } }), waits({ id: 'c', trigger: { kind: 'task', task: 'a', on: 'end' } })] }),
			bot('two', { tasks: [waits({ id: 'theirs', trigger: { kind: 'event', bot: 'one' } }), waits({ id: 'any', trigger: { kind: 'event' } })] }),
		]);
		await moveBot('one', shop);
		expect(stored('one').tasks).toEqual([waits({ id: 'a' }), waits({ id: 'b' }), waits({ id: 'c', trigger: { kind: 'task', task: 'a', on: 'end' } })]);
		expect(stored('two').tasks).toEqual([waits({ id: 'theirs' }), waits({ id: 'any', trigger: { kind: 'event' } })]);
	});

	it('leaves behind a folder of the bot and a watched folder the other workspace may not use', async () => {
		botStore().set('bots', [bot('one', { folder: path.join(folder, 'data', 'workspace'), tasks: [waits({ trigger: { kind: 'files', folder: 'inbox' } })] })]);
		await moveBot('one', shop);
		expect(stored('one')).not.toHaveProperty('folder');
		expect(stored('one').tasks).toEqual([waits({})]);
	});

	it('gives the bot a free name when its own is taken there', async () => {
		botStore().set('bots', [bot('one', { name: 'Engel' }), bot('two', { name: 'engel', workspace: shop })]);
		await moveBot('one', shop);
		expect(stored('one').name).toBe('Engel 2');
	});
});

describe('a copy', () => {
	it('has the setup only, with tasks and secrets of its own', () => {
		const hook = Buffer.from('secret').toString('base64');
		const original = bot('one', {
			tasks: [waits({ id: 'hook', trigger: { kind: 'webhook' }, hook }), waits({ id: 'next', trigger: { kind: 'task', task: 'hook', on: 'end' } })],
			runs: [{ at: '', session: 's', trigger: 'manual', durationMs: 1 }],
			status: { session: 's', kind: 'chat', task: 'x', since: '' },
			description: 'Researches markets.',
		});
		botStore().set('bots', [original]);
		remember('default', 'one', 'Mine');
		const copy = copyBot('one', 'default');
		expect(copy).toMatchObject({ name: 'one 2', description: 'Researches markets.' });
		expect(copy).not.toHaveProperty('runs');
		expect(copy).not.toHaveProperty('status');
		const [first, second] = copy.tasks!;
		expect([first.id, second.id]).not.toEqual(['hook', 'next']);
		expect(first.hook).toEqual(expect.any(String));
		expect(first.hook).not.toBe(hook);
		expect(second.trigger).toEqual({ kind: 'task', task: first.id, on: 'end' });
		expect(existsSync(memory('default', copy.id))).toBe(false);
		expect(stored('one')).toEqual(original);
	});

	it('to another workspace waits for nobody there who is not', () => {
		botStore().set('bots', [bot('one', { tasks: [waits({ trigger: { kind: 'event', bot: 'two' } })] }), bot('two')]);
		expect(copyBot('one', shop)).toMatchObject({ workspace: shop, tasks: [{ text: 'Wait' }] });
		expect(copyBot('one', shop).tasks![0]).not.toHaveProperty('trigger');
		expect(copyBot('one', 'default').tasks![0].trigger).toEqual({ kind: 'event', bot: 'two' });
	});

	it('is refused where the bot could not work in its folder', () => {
		mkdirSync(path.join(folder, 'work'));
		const other = createWorkspace(path.join(folder, 'work')).id;
		botStore().set('bots', [bot('one', { folder: path.join(folder, 'work'), workspace: other })]);
		expect(() => copyBot('one', shop)).toThrow(`A bot cannot work in ${path.join(folder, 'work')}`);
		expect(botStore().get('bots')).toHaveLength(1);
	});
});

it('removes a bot with its memory, and nobody waits for it any more', async () => {
	botStore().set('bots', [
		bot('one', { tasks: [waits({ id: 'mine' })] }),
		bot('two', { tasks: [waits({ id: 'a', trigger: { kind: 'event', bot: 'one' } }), waits({ id: 'b', trigger: { kind: 'task', task: 'mine', on: 'start' } })] }),
	]);
	remember('default', 'one', 'Mine');
	remember('default', 'two', 'Hers');
	await removeBot('one');
	expect(botStore().get('bots')).toEqual([bot('two', { tasks: [waits({ id: 'a' }), waits({ id: 'b' })] })]);
	expect(existsSync(memory('default', 'one'))).toBe(false);
	expect(existsSync(memory('default', 'two'))).toBe(true);
});

it('removes what a bot kept in its workspace while that was sealed', async () => {
	const seal = (sealed: boolean): void => writeWorkspaces(readWorkspaces().map((record) => ({ ...record, sealed })));
	botStore().set('bots', [bot('one', { workspace: shop })]);
	seal(true);
	remember(shop, 'one', 'Mine');
	const kept = memory(shop, 'one');
	seal(false);
	await removeBot('one');
	expect(existsSync(kept)).toBe(false);
});
