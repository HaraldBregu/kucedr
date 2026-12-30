import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BotCards } from '../../../src/renderer/src/pages/home/bots/Cards';
import { cardedBots } from '../../../src/renderer/src/pages/home/bots/carded';
import type { AgentToolPart } from '../../../src/renderer/src/pages/home/context';
import type { Bot } from '../../../src/shared/bot';
import { flush } from './flush';

const list = jest.fn();
let changed = (): void => undefined;
const bot = (name: string, more: Partial<Bot> = {}): Bot => ({ id: `id-${name}`, name, detail: `${name} detail`, description: `${name} description`, avatar: {}, createdAt: '', ...more }) as Bot;
const call = (input: unknown, more: Partial<AgentToolPart> = {}): AgentToolPart => ({ type: 'bot', state: 'output-available', input, ...more }) as AgentToolPart;
async function show(bots: Bot[], props: { all?: boolean; names?: string[] } = { all: true }) {
	list.mockResolvedValue(bots);
	const view = render(<BotCards all={props.all ?? false} names={props.names ?? []} />);
	await flush();
	return view;
}
const cards = (): HTMLElement[] => screen.queryAllByRole('listitem');

beforeEach(() => {
	list.mockReset();
	Object.defineProperty(window, 'bots', { configurable: true, value: { list } });
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			onSessionsChanged: (listener: () => void) => {
				changed = listener;
				return () => undefined;
			},
		},
	});
});

describe('the bots a reply shows', () => {
	it('are all of them, or those named, once each and in the order asked for', () => {
		expect(cardedBots([call({ action: 'list', cards: true })])).toEqual({ all: true, names: [] });
		expect(cardedBots([call({ action: 'show', name: 'Zed', cards: true }), call({ action: 'show', name: 'Ada', cards: true }), call({ action: 'show', name: 'zed', cards: true })])).toEqual({ all: false, names: ['zed', 'ada'] });
	});

	it.each<[string, AgentToolPart]>([
		['a look at the bots for itself', call({ action: 'list' })],
		['a call that is not done', call({ action: 'list', cards: true }, { state: 'input-available' })],
		['a call that failed', call({ action: 'list', cards: true }, { state: 'output-error' })],
		['another tool', call({ action: 'list', cards: true }, { type: 'channels' })],
		['another action', call({ action: 'delete', name: 'Ada', cards: true })],
		['a bot without a name', call({ action: 'show', name: 3, cards: true })],
		['no input', call(null)],
	])('are none for %s', (_name, tool) => {
		expect(cardedBots([tool])).toBeUndefined();
	});
});

describe('the cards', () => {
	it('open the chat of the bot that is clicked', async () => {
		const opened = jest.fn();
		const listen = (event: Event): void => void opened((event as CustomEvent<string>).detail);
		window.addEventListener('kucedr:open-bot', listen);
		await show([bot('Ada'), bot('Bea')]);
		expect(cards()).toHaveLength(2);
		await userEvent.click(within(cards()[1]).getByRole('button'));
		window.removeEventListener('kucedr:open-bot', listen);
		expect(opened.mock.calls).toEqual([['id-Bea']]);
	});

	it('open the menu of the bot with the right button', async () => {
		const asked = jest.fn();
		const listen = (event: Event): void => void asked((event as CustomEvent<string>).detail);
		window.addEventListener('kucedr:bot-menu', listen);
		await show([bot('Ada'), bot('Bea')]);
		fireEvent.contextMenu(within(cards()[1]).getByRole('button'));
		window.removeEventListener('kucedr:bot-menu', listen);
		expect(asked.mock.calls).toEqual([['id-Bea']]);
	});

	it('tell how each bot is now', async () => {
		const status = { session: 's', kind: 'chat', task: 'x', since: '' } as Bot['status'];
		const runs = [{ at: '', session: 'r', trigger: 'manual', durationMs: 1, error: 'No key' }] as Bot['runs'];
		await show([bot('Off', { disabled: true, status, runs }), bot('Works', { status, runs }), bot('Broke', { runs }), bot('Rests', { runs: [{ ...runs![0], error: undefined }, runs![0]] })]);
		const states = (): (string | undefined)[] => cards().map((card) => ['Disabled', 'Working', 'Last run failed'].filter((state) => within(card).queryByText(state)).join());
		expect(states()).toEqual(['Disabled', 'Working', 'Last run failed', '']);
		list.mockResolvedValue([bot('Off'), bot('Works')]);
		await act(async () => changed());
		expect(states()).toEqual(['', '']);
	});

	it('leave out a bot deleted since, and themselves when none is left', async () => {
		const { container } = await show([bot('Ada')], { names: ['gone', 'ada'] });
		expect(cards()).toHaveLength(1);
		list.mockResolvedValue([]);
		await act(async () => changed());
		expect(container).toBeEmptyDOMElement();
	});

	it('show the model and tasks of one bot, and only how many tasks among several', async () => {
		const tasks = [{ id: 't', text: 'Read the news', trigger: { kind: 'schedule', cron: '0 9 * * *' } }] as Bot['tasks'];
		const ada = bot('Ada', { model: { providerId: 'p', modelId: 'model-x' }, tasks });
		const { unmount } = await show([ada, bot('Bea')], { names: ['ada'] });
		expect(within(cards()[0]).getByText('model-x')).toBeInTheDocument();
		expect(within(cards()[0]).getByText('Read the news')).toBeInTheDocument();
		unmount();
		await show([ada, bot('Bea')], { names: ['bea', 'ada'] });
		expect(cards().map((card) => within(card).getByRole('button').title)).toEqual(['Message Bea', 'Message Ada']);
		expect(within(cards()[1]).queryByText('model-x')).not.toBeInTheDocument();
		expect(within(cards()[1]).queryByText('Read the news')).not.toBeInTheDocument();
		expect(within(cards()[1]).getByText('Background tasks · 1')).toBeInTheDocument();
	});
});
