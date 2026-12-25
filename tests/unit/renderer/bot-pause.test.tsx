import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import it_ from '../../../resources/i18n/it/main.json';
import { BotPause } from '../../../src/renderer/src/pages/home/bots/Pause';
import { pausable } from '../../../src/renderer/src/pages/home/bots/pausable';
import { PauseToggle } from '../../../src/renderer/src/pages/home/bots/Toggle';
import type { AgentSessionSummary } from '../../../src/shared/agent_types';
import type { Bot, BotStatus } from '../../../src/shared/bot';

const pause = jest.fn();
const status: BotStatus = { session: 'one', kind: 'chat', task: 'Fix the login form', since: '2026-01-01T00:00:00.000Z' };
const bot = (more: Partial<Bot> = {}): Bot => ({ id: 'bot-1', name: 'Brunel', description: '', createdAt: '2026-01-01T00:00:00.000Z', ...more }) as Bot;
const chat = (id: string, more: Partial<AgentSessionSummary> = {}): AgentSessionSummary => ({ id, title: id, createdAtMs: 1, category: 'main', bot: 'bot-1', ...more }) as AgentSessionSummary;

beforeAll(async () => {
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en }, it: { translation: it_ } }, interpolation: { escapeValue: false } });
});

beforeEach(async () => {
	await i18n.changeLanguage('en');
	pause.mockReset().mockResolvedValue(undefined);
	Object.defineProperty(window, 'bots', { configurable: true, value: { pause } });
});

describe('BotPause', () => {
	it('offers to pause a bot that is ready, and says what that does', async () => {
		render(<BotPause bot={bot()} chats={[]} />);
		expect(screen.getByText('Ready')).toBeInTheDocument();
		expect(screen.getByText('Pausing it stops its work and its background tasks until you resume it.')).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
		expect(pause).toHaveBeenCalledWith('bot-1', true, undefined);
	});

	it('shows what the bot works on', () => {
		const { rerender } = render(<BotPause bot={bot({ status })} chats={[chat('one', { runStatus: 'running' })]} />);
		expect(screen.getByText('Working')).toBeInTheDocument();
		expect(screen.getByText('Fix the login form')).toBeInTheDocument();

		rerender(<BotPause bot={bot({ status: { ...status, count: 2 } })} chats={[]} />);
		expect(screen.getByText('2 sessions running')).toBeInTheDocument();
		expect(screen.queryByText('Fix the login form')).not.toBeInTheDocument();
	});

	it('says that a chat needs the user before that the bot works', () => {
		render(<BotPause bot={bot({ status })} chats={[chat('one', { needs: 'May I run the tests?' })]} />);
		expect(screen.getByText('Needs you')).toBeInTheDocument();
		expect(screen.queryByText('Working')).not.toBeInTheDocument();
	});

	it('lets a paused bot go on, and counts the chats that do', async () => {
		const { rerender } = render(<BotPause bot={bot({ paused: true })} chats={[chat('one', { paused: true }), chat('two')]} />);
		expect(screen.getByText('Paused')).toBeInTheDocument();
		expect(screen.getByText('1 chat goes on where it left off when you resume it.')).toBeInTheDocument();

		rerender(<BotPause bot={bot({ paused: true })} chats={[chat('one', { paused: true }), chat('two', { paused: true })]} />);
		expect(screen.getByText('2 chats go on where they left off when you resume it.')).toBeInTheDocument();

		rerender(<BotPause bot={bot({ paused: true })} chats={[]} />);
		expect(screen.getByText('It starts nothing by itself. What you write to it still goes ahead.')).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
		expect(pause).toHaveBeenCalledWith('bot-1', false, undefined);
	});

	it('puts an error where the hint was until the button is pressed again', async () => {
		pause.mockRejectedValueOnce(new Error('The bot was not found.'));
		render(<BotPause bot={bot()} chats={[]} />);
		await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
		expect(await screen.findByRole('alert')).toHaveTextContent('The bot was not found.');

		await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
		await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
		expect(screen.getByText(/^Pausing it stops its work/)).toBeInTheDocument();
	});

	it('speaks Italian', async () => {
		await i18n.changeLanguage('it');
		const { rerender } = render(<BotPause bot={bot()} chats={[]} />);
		expect(screen.getByText('Pronto')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Pausa' })).toBeInTheDocument();

		rerender(<BotPause bot={bot({ paused: true })} chats={[chat('one', { paused: true }), chat('two', { paused: true })]} />);
		expect(screen.getByText('Quando lo riprendi, 2 chat ripartono da dove si erano fermate.')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Riprendi' })).toBeInTheDocument();
	});
});

it('pauses only the terminal of the chat a button is for', async () => {
	const { rerender } = render(<PauseToggle bot="bot-1" session="one" onError={jest.fn()} />);
	await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
	expect(pause).toHaveBeenLastCalledWith('bot-1', true, 'one');

	rerender(<PauseToggle bot="bot-1" session="one" paused onError={jest.fn()} />);
	await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
	expect(pause).toHaveBeenLastCalledWith('bot-1', false, 'one');
});

it.each([
	['a terminal at work', { program: 'claude', runStatus: 'running' }, true],
	['a paused terminal', { program: 'claude', paused: true }, true],
	['a terminal at rest', { program: 'claude' }, false],
	['a terminal that waits for the user', { program: 'claude', runStatus: 'running', needs: 'May I?' }, false],
	['a chat at work that is no terminal', { runStatus: 'running' }, false],
	['a paused chat that is no terminal', { paused: true }, false],
] as const)('knows whether a chat can be paused by itself: %s', (_name, more, expected) => {
	expect(pausable(chat('one', more))).toBe(expected);
});
