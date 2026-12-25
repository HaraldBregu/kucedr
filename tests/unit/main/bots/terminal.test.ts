import { randomUUID } from 'node:crypto';
import type { Bot, BotStatus } from '../../../../src/shared/bot';
import type { TerminalProgram } from '../../../../src/shared/terminal';
import { SessionCoordinator } from '../../../../src/main/agent/session/coordinator';
import { loadMessagesBySessionId } from '../../../../src/main/agent/session/session_load_messages_by_session_id';
import { startInfo } from '../../../../src/main/agent/session/session_start_info';
import { toTextContent } from '../../../../src/main/agent/session/session_to_text_content';
import { TerminalChats, type TerminalHost } from '../../../../src/main/bots/engines/terminal';
import { botLoops } from '../../../../src/main/bots/loops';
import { botNeeds } from '../../../../src/main/bots/needs';
import { botStore } from '../../../../src/main/bots/store';
import type { BotTerminal, BotTerminals } from '../../../../src/main/terminal/bot';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';

const BOT = 'bot-1';
const ESCAPE = '\x1b';
const GO_ON = 'Continue where you left off.';

// A coding agent's program in a terminal: it shows what is typed, starts a turn on Enter and stops it on the last of so many Escapes.
interface Program extends BotTerminals {
	readonly keys: string[];
	turn?: string;
	terminal?: BotTerminal;
	opened: number;
	escapes: number;
	submit(text: string): void;
	print(): void;
}

interface Setup {
	readonly chats: TerminalChats;
	readonly program: Program;
	readonly session: string;
	readonly host: jest.Mocked<Pick<TerminalHost, 'ended' | 'save' | 'asking'>>;
	// What the user types and sends there.
	readonly write: (text: string) => void;
	readonly escapes: () => number;
}

const bot = (more: Partial<Bot> = {}): Bot => ({ id: BOT, name: 'Brunel', description: 'Fixes bugs.', createdAt: '2026-01-01T00:00:00.000Z', ...more }) as Bot;
const seconds = (count: number): Promise<void> => jest.advanceTimersByTimeAsync(count * 1000);
// What the chat keeps: who said what.
const kept = (session: string): string[] => loadMessagesBySessionId(session, resolveWorkspace('default').sessions, false).map(({ role, content }) => `${role}: ${toTextContent(content)}`);
const working = (): string[] => (botLoops.get(BOT) ?? []).map(({ task }) => task);

async function setup(name: TerminalProgram = 'claude', { open = true, escapes = 1, stored = bot() } = {}): Promise<Setup> {
	const { id, sessions } = resolveWorkspace('default');
	const session = randomUUID();
	botStore().set('bots', [stored]);
	startInfo(sessions, session, { workspace: id, bot: BOT, program: name });
	const host = {
		sessions: new SessionCoordinator(),
		leaving: () => false,
		memory: () => undefined,
		role: () => 'You are Brunel.',
		tools: () => ({ list: [] }) as never,
		mark: (botId: string, chat: string, status?: BotStatus) => {
			const others = (botLoops.get(botId) ?? []).filter((loop) => loop.session !== chat);
			botLoops.set(botId, status ? [...others, status] : others);
		},
		save: jest.fn(),
		ran: jest.fn(),
		asking: jest.fn(() => undefined),
		ended: jest.fn(),
	};
	const chats = new TerminalChats(host);
	let line = '';
	let left = 0;
	const program: Program = {
		keys: [],
		opened: 0,
		escapes,
		print: () => chats.printed(session, 'x'),
		submit: (text) => {
			program.turn = text;
			left = program.escapes;
			program.terminal?.working(text, Date.now(), false, Date.now());
		},
		open: async (chat, agent) => {
			program.opened += 1;
			line = '';
			program.terminal = await chats.chat(chat, agent);
			program.print();
			const first = program.terminal?.take();
			if (first) program.submit(first);
		},
		close: () => program.terminal?.closed(),
		watched: () => true,
		type: (_chat, data) => {
			program.keys.push(data);
			if (data === ESCAPE) {
				if (program.turn && --left <= 0) {
					program.turn = undefined;
					program.terminal?.rested();
				}
			} else if (data === '\x03') line = '';
			else if (data === '\r') {
				const text = line.trim();
				line = '';
				if (text) program.submit(text);
			} else line += data;
			program.print();
			return true;
		},
		screen: async () => `${program.turn ?? ''}> ${line}`,
		adopt: async () => undefined,
		ready: async () => undefined,
	};
	chats.programs = program;
	if (open) await program.open(session, name, '/tmp');
	const write = (text: string): void => {
		for (const data of [text, '\r']) {
			chats.typed(session, data);
			program.type(session, data);
		}
		program.keys.splice(-2);
	};
	return { chats, program, session, host, write, escapes: () => program.keys.filter((key) => key === ESCAPE).length };
}

const end = ({ program }: Setup, reply: string): void => {
	const asked = program.turn ?? '';
	program.turn = undefined;
	program.terminal?.ended({ asked, reply, startedAt: Date.now(), endedAt: Date.now() });
};

beforeEach(() => {
	jest.useFakeTimers();
	botLoops.clear();
	botNeeds.clear();
});

afterEach(() => jest.useRealTimers());

describe('a turn of the user', () => {
	it('is stopped with Escape, kept, and told to go on', async () => {
		const chat = await setup();
		chat.write('Fix the login form');
		expect(working()).toEqual(['Fix the login form']);

		chat.chats.pause(chat.session);
		await seconds(5);
		expect(chat.program.keys).toEqual([ESCAPE]);
		expect(working()).toEqual([]);
		expect(chat.chats.paused()).toMatchObject([{ bot: BOT, status: { session: chat.session, task: 'Fix the login form' } }]);
		expect(chat.host.ended).not.toHaveBeenCalled();

		chat.chats.play(chat.session);
		await seconds(5);
		expect(chat.program.turn).toBe(`${GO_ON} If you do not know it yet, this is the last message you were given:\n\nFix the login form`);
		expect(working()).toEqual(['Fix the login form']);
		expect(chat.chats.paused()).toEqual([]);

		end(chat, 'Fixed.');
		await seconds(5);
		expect(working()).toEqual([]);
		expect(chat.host.ended).toHaveBeenCalledTimes(1);
		expect(chat.host.ended).toHaveBeenCalledWith(BOT, 'default', chat.session, expect.objectContaining({ reply: 'Fixed.' }));
		expect(kept(chat.session)).toEqual(['user: Fix the login form', 'assistant: Fixed.']);
	});

	it('is told its own message again when it is paused a second time', async () => {
		const chat = await setup();
		chat.write('Fix the login form');
		for (let time = 0; time < 2; time++) {
			chat.chats.pause(chat.session);
			await seconds(5);
			chat.chats.play(chat.session);
			await seconds(5);
		}
		expect(chat.program.turn).toBe(`${GO_ON} If you do not know it yet, this is the last message you were given:\n\nFix the login form`);
		expect(chat.chats.paused()).toEqual([]);
	});

	it('gives way to what the user writes while it is paused', async () => {
		const chat = await setup();
		chat.write('Fix the login form');
		chat.chats.pause(chat.session);
		await seconds(5);

		chat.write('Only list the fixes');
		await seconds(5);
		expect(chat.program.turn).toBe('Only list the fixes');
		expect(working()).toEqual(['Only list the fixes']);
		expect(chat.chats.paused()).toEqual([]);
		expect(chat.program.keys).toEqual([ESCAPE]);

		chat.chats.play(chat.session);
		await seconds(5);
		expect(chat.program.turn).toBe('Only list the fixes');
	});

	it('is stopped again when a menu took the Escape', async () => {
		const chat = await setup('claude', { escapes: 2 });
		chat.write('Fix the login form');
		chat.chats.pause(chat.session);
		await seconds(2);
		expect(chat.program.turn).toBe('Fix the login form');
		chat.program.print();
		await jest.advanceTimersByTimeAsync(900);
		chat.program.print();
		await seconds(1);
		expect(chat.program.turn).toBeUndefined();
		expect(chat.escapes()).toBe(2);
		expect(chat.chats.paused()).toHaveLength(1);
	});

	it('goes on in a program that was opened again after it closed', async () => {
		const chat = await setup();
		chat.write('Fix the login form');
		chat.chats.pause(chat.session);
		await seconds(5);
		chat.program.terminal?.closed(0);
		expect(chat.chats.paused()).toHaveLength(1);
		expect(chat.host.ended).not.toHaveBeenCalled();

		chat.chats.play(chat.session);
		await seconds(5);
		expect(chat.program.opened).toBe(2);
		expect(chat.program.turn).toContain('Fix the login form');
		expect(working()).toEqual(['Fix the login form']);
		end(chat, 'Fixed.');
		await seconds(5);
		expect(kept(chat.session)).toEqual(['user: Fix the login form', 'assistant: Fixed.']);
	});

	it('is known after a restart of the app', async () => {
		const chat = await setup();
		const status: BotStatus = { session: chat.session, kind: 'chat', task: 'Fix the login form', since: new Date().toISOString() };
		chat.chats.resume(BOT, chat.session, {}, undefined, status);
		expect(chat.chats.paused()).toEqual([{ bot: BOT, status }]);
		expect(working()).toEqual([]);

		chat.chats.play(chat.session);
		await seconds(5);
		expect(chat.program.turn).toContain('Fix the login form');
		expect(working()).toEqual(['Fix the login form']);
		end(chat, 'Fixed.');
		await seconds(5);
		expect(kept(chat.session)).toEqual(['user: Fix the login form', 'assistant: Fixed.']);
	});
});

it.each([
	['codex', 1],
	['opencode', 2],
	['pi', 3],
	['cline', 3],
] as const)('stops %s with as many Escapes as it wants and only tells it to go on', async (name, escapes) => {
	const chat = await setup(name, { escapes });
	chat.write('Fix the login form');
	chat.chats.pause(chat.session);
	await seconds(10);
	expect(chat.program.turn).toBeUndefined();
	expect(chat.escapes()).toBe(escapes);

	chat.chats.play(chat.session);
	await seconds(5);
	expect(chat.program.turn).toBe(GO_ON);
	end(chat, 'Fixed.');
	await seconds(5);
	expect(kept(chat.session)).toEqual(['user: Fix the login form', 'assistant: Fixed.']);
});

it('stops a turn the program starts by itself while it is paused', async () => {
	const chat = await setup();
	chat.write('Fix the login form');
	chat.chats.pause(chat.session);
	await seconds(5);

	chat.program.turn = 'A command ended.';
	chat.program.terminal?.working('A command ended.', Date.now(), false, 0);
	await seconds(5);
	expect(chat.program.turn).toBeUndefined();
	expect(working()).toEqual([]);
	expect(chat.chats.paused()).toMatchObject([{ status: { task: 'Fix the login form' } }]);

	chat.chats.play(chat.session);
	await seconds(5);
	expect(chat.program.turn).toContain('Fix the login form');
	expect(chat.program.turn).not.toContain('A command ended.');
});

// From before anything is typed until the program has just had it.
it.each([600, 1300, 1900, 2600, 3200])('loses nothing when it is paused again %i ms after it was told to go on', async (ms) => {
	const chat = await setup();
	chat.write('Fix the login form');
	chat.chats.pause(chat.session);
	await seconds(5);
	chat.chats.play(chat.session);
	await jest.advanceTimersByTimeAsync(ms);
	chat.chats.pause(chat.session);
	await seconds(8);
	expect(await chat.program.screen(chat.session)).toBe('> ');
	expect(chat.chats.paused()).toHaveLength(1);
	expect(working()).toEqual([]);

	chat.chats.play(chat.session);
	await seconds(12);
	expect(chat.program.turn).toBe(`${GO_ON} If you do not know it yet, this is the last message you were given:\n\nFix the login form`);
	expect(working()).toEqual(['Fix the login form']);
});

it('leaves a program that waits for the user as it is', async () => {
	const chat = await setup();
	chat.write('Fix the login form');
	chat.program.terminal?.asking('May I run the tests?');
	chat.chats.pause(chat.session);
	await seconds(5);
	expect(chat.program.keys).toEqual([]);
	expect(chat.chats.paused()).toEqual([]);
	expect(botNeeds.get(chat.session)).toBe('May I run the tests?');
});

it('has nothing to pause in a program at rest', async () => {
	const chat = await setup();
	chat.chats.pause(chat.session);
	chat.chats.play(chat.session);
	await seconds(5);
	expect(chat.program.keys).toEqual([]);
	expect(chat.chats.paused()).toEqual([]);
});

describe('work the app gave the chat', () => {
	it('ends once for its caller, after the pause', async () => {
		const chat = await setup();
		const done = jest.fn();
		chat.chats.start(bot(), chat.session, 'Check the tests', 'main', done);
		await seconds(5);
		expect(chat.program.turn).toBe('Check the tests');

		chat.chats.pause(chat.session);
		await seconds(5);
		expect(working()).toEqual([]);
		expect(done).not.toHaveBeenCalled();

		chat.chats.play(chat.session);
		await seconds(5);
		expect(chat.program.turn).toContain(GO_ON);
		expect(working()).toEqual(['Check the tests']);
		end(chat, 'All green.');
		await seconds(5);
		expect(done).toHaveBeenCalledTimes(1);
		expect(done).toHaveBeenCalledWith('All green.', undefined, false, expect.any(Number), true);
	});

	it('waits for a bot that is paused and is then given as it is', async () => {
		const chat = await setup('claude', { open: false, stored: bot({ paused: true }) });
		chat.chats.start(bot({ paused: true }), chat.session, 'Check the tests', 'main', jest.fn());
		await seconds(5);
		expect(chat.program.opened).toBe(0);
		expect(working()).toEqual([]);
		expect(chat.chats.paused()).toMatchObject([{ status: { task: 'Check the tests' } }]);

		botStore().set('bots', [bot()]);
		chat.chats.play(chat.session);
		await seconds(5);
		expect(chat.program.opened).toBe(1);
		expect(chat.program.turn).toBe('Check the tests');
		expect(working()).toEqual(['Check the tests']);
	});

	it('is given as it is when it was paused before its program had opened', async () => {
		const chat = await setup('claude', { open: false });
		const { open } = chat.program;
		chat.program.open = async (...args) => {
			await new Promise((done) => setTimeout(done, 3000));
			return open(...args);
		};
		chat.chats.start(bot(), chat.session, 'Check the tests', 'main', jest.fn());
		await seconds(1);
		chat.chats.pause(chat.session);
		await seconds(8);
		expect(chat.program.turn).toBeUndefined();
		expect(chat.program.keys).toEqual([]);

		chat.chats.play(chat.session);
		await seconds(8);
		expect(chat.program.turn).toBe('Check the tests');
	});

	it('is stopped when its program tells of the turn only after the pause', async () => {
		const chat = await setup();
		const { submit } = chat.program;
		const done = jest.fn();
		chat.program.submit = (text) => {
			chat.program.turn = text;
			setTimeout(() => submit(text), 700);
		};
		chat.chats.start(bot(), chat.session, 'Check the tests', 'main', done);
		while (!chat.program.turn) await jest.advanceTimersByTimeAsync(100);
		chat.chats.pause(chat.session);
		await seconds(8);
		expect(chat.program.turn).toBeUndefined();
		expect(chat.chats.paused()).toHaveLength(1);

		chat.program.submit = submit;
		chat.chats.play(chat.session);
		await seconds(8);
		end(chat, 'All green.');
		await seconds(5);
		expect(done).toHaveBeenCalledTimes(1);
		expect(done).toHaveBeenCalledWith('All green.', undefined, false, expect.any(Number), true);
	});

	it('that waits behind a turn of the user still comes after it', async () => {
		const chat = await setup();
		const done = jest.fn();
		chat.write('Fix the login form');
		chat.chats.start(bot(), chat.session, 'Check the tests', 'main', done);
		chat.chats.pause(chat.session);
		await seconds(5);
		expect(chat.chats.paused()).toMatchObject([{ status: { task: 'Check the tests' } }]);

		chat.chats.play(chat.session);
		await seconds(5);
		expect(chat.program.turn).toContain('Fix the login form');
		end(chat, 'Fixed.');
		await seconds(10);
		expect(chat.program.turn).toBe('Check the tests');
		end(chat, 'All green.');
		await seconds(5);
		expect(done).toHaveBeenCalledTimes(1);
		expect(done).toHaveBeenCalledWith('All green.', undefined, false, expect.any(Number), true);
	});

	it('is stopped for good by a stop while it is paused', async () => {
		const chat = await setup();
		const done = jest.fn();
		chat.chats.start(bot(), chat.session, 'Check the tests', 'main', done);
		await seconds(5);
		chat.chats.pause(chat.session);
		await seconds(5);

		chat.chats.stop(chat.session, true);
		expect(done).toHaveBeenCalledTimes(1);
		expect(done).toHaveBeenCalledWith(undefined, undefined, true, undefined, true);
		expect(chat.chats.paused()).toEqual([]);
		chat.chats.play(chat.session);
		await seconds(5);
		expect(chat.program.turn).toBeUndefined();
	});
});
