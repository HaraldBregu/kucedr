import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { BotTaskRow } from '../../../src/renderer/src/pages/home/bots/Task';
import { describeTrigger, readSchedule } from '../../../src/renderer/src/pages/home/bots/triggers/describe';
import type { Bot, BotTaskInput, BotTrigger } from '../../../src/shared/bot';
import { flush } from './flush';

const hook = jest.fn();
const folder = jest.fn();
const webhookRead = jest.fn();
const writeText = jest.fn();
const onChange = jest.fn();

const bot = (id: string, name: string, tasks: { id: string; text: string }[] = []): Bot => ({ id, name, tasks }) as unknown as Bot;
const eve = bot('eve', 'Eve', [{ id: 'eve-news', text: 'Read the news\nin Italian' }]);
const agents = [
	{ id: 'claude', name: 'Claude', fallback: 'opus', models: [{ id: 'opus', name: 'Opus', thinkingLevels: ['low', 'high'] as const }, { id: 'haiku', name: 'Haiku' }] },
];
const models = [{ id: 'acme', name: 'Acme', models: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }] }];

function Form({ start, ...props }: { start: BotTaskInput } & Partial<Parameters<typeof BotTaskRow>[0]>) {
	const [task, setTask] = useState(start);
	return (
		<BotTaskRow
			{...props}
			task={task}
			onChange={(next) => {
				onChange(next);
				setTask(next);
			}}
		/>
	);
}
const show = (trigger?: BotTrigger, props: Partial<Parameters<typeof BotTaskRow>[0]> = {}, more: Partial<BotTaskInput> = {}) =>
	render(<Form start={{ id: 'mine', text: 'File the inbox', ...(trigger ? { trigger } : {}), ...more }} {...props} />);
const trigger = (): BotTrigger | undefined => onChange.mock.lastCall?.[0].trigger;
const start = (name: string): Promise<void> => userEvent.click(within(screen.getByRole('group', { name: 'Starts' })).getByRole('button', { name }));
const choose = async (label: string, option: string): Promise<void> => {
	await userEvent.click(screen.getByRole('combobox', { name: label }));
	await userEvent.click(await screen.findByRole('option', { name: option }));
};

beforeEach(() => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	hook.mockReset().mockResolvedValue({ port: 4107, token: 'sesame' });
	webhookRead.mockReset().mockResolvedValue({ port: 4107, token: 'main-secret' });
	folder.mockReset().mockResolvedValue(undefined);
	writeText.mockReset().mockResolvedValue(undefined);
	Object.defineProperty(window, 'bots', { configurable: true, value: { hook, folder } });
	Object.defineProperty(window, 'tasks', { configurable: true, value: { webhookRead } });
	Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

describe('what starts a task', () => {
	it.each([
		['Time', { kind: 'schedule', cron: '0 9 * * *' }],
		['Files', { kind: 'files', folder: '' }],
		['Web request', { kind: 'webhook' }],
		['Web page', { kind: 'page', url: '', minutes: 60 }],
		['Another bot', { kind: 'event' }],
		['Computer', { kind: 'device', on: 'wake' }],
		['Another task', { kind: 'task', task: 'eve-news', on: 'end' }],
	] as const)('%s begins with its usual settings and keeps the rest of the task', async (name, expected) => {
		show(undefined, { bots: [eve] }, { model: { providerId: 'acme', modelId: 'one' } });
		expect(screen.getByText('It runs only when you or the assistant start it.')).toBeInTheDocument();
		await start(name);
		expect(onChange).toHaveBeenLastCalledWith({ id: 'mine', text: 'File the inbox', model: { providerId: 'acme', modelId: 'one' }, trigger: expected });
		await userEvent.click(screen.getByRole('button', { name: `Remove trigger: ${name}` }));
		expect(onChange.mock.lastCall[0]).toEqual({ id: 'mine', text: 'File the inbox', model: { providerId: 'acme', modelId: 'one' } });
	});

	it('cannot be another task while there is none, and never the task itself', async () => {
		show(undefined, { tasks: [{ id: 'mine', text: 'File the inbox' }, { id: 'empty', text: '  ' }] });
		const button = within(screen.getByRole('group', { name: 'Starts' })).getByRole('button', { name: 'Another task' });
		expect(button).toBeDisabled();
	});

	it('is the start or the end of a task picked from this bot or another one', async () => {
		show({ kind: 'task', task: 'own', on: 'end' }, { bots: [eve], tasks: [{ id: 'own', text: 'Write the brief' }, { id: 'mine', text: 'File the inbox' }] });
		expect(screen.getByRole('combobox', { name: 'Task' })).toHaveTextContent('Write the brief');
		await userEvent.click(screen.getByRole('combobox', { name: 'Task' }));
		expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['Write the brief', 'Read the news']);
		await userEvent.click(screen.getByRole('option', { name: 'Read the news' }));
		expect(trigger()).toEqual({ kind: 'task', task: 'eve-news', on: 'end' });
		await choose('When it', 'Starts');
		expect(trigger()).toEqual({ kind: 'task', task: 'eve-news', on: 'start' });
	});

	it.each([
		['Every hour', '0 * * * *'],
		['Every day', '30 7 * * *'],
		['Monday to Friday', '30 7 * * 1-5'],
		['Every week', '30 7 * * 1'],
	])('is a time: %s', async (repeat, cron) => {
		show({ kind: 'schedule', cron: repeat === 'Every day' ? '30 7 * * 1' : '30 7 * * *' });
		await choose('Repeats', repeat);
		expect(trigger()).toEqual({ kind: 'schedule', cron });
	});

	it('is a time of the day and a day of the week', async () => {
		show({ kind: 'schedule', cron: '30 7 * * 1' });
		fireEvent.change(within(screen.getByRole('group', { name: 'Time' })).getByLabelText('Time'), { target: { value: '18:05' } });
		expect(trigger()).toEqual({ kind: 'schedule', cron: '5 18 * * 1' });
		await choose('Day', 'Sunday');
		expect(trigger()).toEqual({ kind: 'schedule', cron: '5 18 * * 0' });
		fireEvent.change(within(screen.getByRole('group', { name: 'Time' })).getByLabelText('Time'), { target: { value: '' } });
		expect(trigger()).toEqual({ kind: 'schedule', cron: '0 9 * * 0' });
	});

	it('stays a schedule of its own while that is typed, even when it reads like a simple one', async () => {
		show({ kind: 'schedule', cron: '30 7 * * *' });
		await choose('Repeats', 'Custom schedule');
		expect(trigger()).toEqual({ kind: 'schedule', cron: '' });
		fireEvent.change(screen.getByLabelText('Cron expression'), { target: { value: '0 9 * * *' } });
		expect(trigger()).toEqual({ kind: 'schedule', cron: '0 9 * * *' });
		expect(screen.getByLabelText('Cron expression')).toHaveValue('0 9 * * *');
		await choose('Repeats', 'When the app starts');
		expect(trigger()).toEqual({ kind: 'start' });
		expect(screen.queryByLabelText('Cron expression')).not.toBeInTheDocument();
	});

	it('is a change in a folder picked inside the one the bot works in', async () => {
		show({ kind: 'files', folder: 'inbox' }, { folder: '/work/site' });
		await userEvent.click(screen.getByRole('button', { name: 'Choose a folder' }));
		expect(folder).toHaveBeenCalledWith('/work/site');
		expect(onChange).not.toHaveBeenCalled();
		folder.mockResolvedValue('');
		await userEvent.click(screen.getByRole('button', { name: 'Choose a folder' }));
		await waitFor(() => expect(trigger()).toEqual({ kind: 'files', folder: '' }));
	});

	it('says why a folder outside cannot be picked and keeps the one it has', async () => {
		folder.mockRejectedValue(new Error('Pick a folder inside the one the bot works in.'));
		show({ kind: 'files', folder: 'inbox' });
		await userEvent.click(screen.getByRole('button', { name: 'Choose a folder' }));
		expect(await screen.findByText('Pick a folder inside the one the bot works in.')).toBeInTheDocument();
		expect(onChange).not.toHaveBeenCalled();
		expect(screen.getByLabelText('Folder')).toHaveValue('inbox');
	});

	it('is a change of a web page, looked at as often as picked', async () => {
		show({ kind: 'page', url: '', minutes: 60 });
		fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'https://example.com/news' } });
		await choose('Check every', '15 minutes');
		expect(trigger()).toEqual({ kind: 'page', url: 'https://example.com/news', minutes: 15 });
	});

	it('is the work of another bot, with a command only when it waits for commands', async () => {
		show({ kind: 'event' }, { bots: [eve] });
		await choose('Bot', 'Eve');
		expect(trigger()).toEqual({ kind: 'event', bot: 'eve' });
		await choose('When it', 'Ends a command');
		fireEvent.change(screen.getByLabelText('Only commands with'), { target: { value: 'npm test' } });
		expect(trigger()).toEqual({ kind: 'event', bot: 'eve', outcome: 'command', command: 'npm test' });
		await choose('When it', 'Fails');
		expect(trigger()).toEqual({ kind: 'event', bot: 'eve', outcome: 'failed' });
		await choose('Bot', 'Any bot');
		await choose('When it', 'Finishes or fails');
		expect(trigger()).toEqual({ kind: 'event' });
	});

	it('is a signal of the computer', async () => {
		show({ kind: 'device', on: 'wake' });
		await userEvent.click(screen.getByRole('button', { name: 'Is back online' }));
		expect(trigger()).toEqual({ kind: 'device', on: 'online' });
	});
});

describe('a task that starts on a web request', () => {
	it('has no address before the bot is saved', async () => {
		show({ kind: 'webhook' });
		await flush();
		expect(hook).not.toHaveBeenCalled();
		expect(screen.getByText(/Save the bot to get the address and its secret/)).toBeInTheDocument();
		expect(screen.queryByLabelText('Secret')).not.toBeInTheDocument();
	});

	it('shows its address on this computer and keeps its secret covered, both to copy', async () => {
		show({ kind: 'webhook' }, { botId: 'adam' });
		const address = await screen.findByLabelText('Address');
		expect(hook).toHaveBeenCalledWith('adam', 'mine');
		const url = (address as HTMLInputElement).value;
		expect(new URL(url).hostname).toBe('127.0.0.1');
		expect(url).toContain('4107');
		expect(url).toContain('mine');
		expect(url).not.toContain('sesame');
		expect(screen.getByLabelText('Secret')).toHaveAttribute('type', 'password');
		fireEvent.click(screen.getByRole('button', { name: 'Copy secret' }));
		expect(writeText).toHaveBeenLastCalledWith('sesame');
		fireEvent.click(screen.getByRole('button', { name: 'Copy command' }));
		expect(writeText).toHaveBeenLastCalledWith(`curl -X POST ${url} -H "Authorization: Bearer sesame" -H "Content-Type: text/plain" -d "What happened"`);
		await flush();
	});

	it('reads the secret of an assistant task from the assistant', async () => {
		show({ kind: 'webhook' }, { main: true });
		expect(await screen.findByLabelText('Secret')).toHaveValue('main-secret');
		expect(webhookRead).toHaveBeenCalledWith('mine');
		expect(hook).not.toHaveBeenCalled();
	});
});

describe('what a task runs on', () => {
	const list = async (name: string): Promise<void> => void (await userEvent.click(screen.getByRole('button', { name })));
	const last = (): Partial<BotTaskInput> => {
		const { harness, model, effort } = onChange.mock.lastCall[0];
		return { harness, model, effort };
	};

	it('is a coding agent or a model, never both', async () => {
		show({ kind: 'webhook' }, { agents, models }, { model: { providerId: 'acme', modelId: 'one' }, effort: 'high' });
		await list('Harness');
		await userEvent.click(await screen.findByRole('menuitemradio', { name: /Haiku/ }));
		expect(last()).toEqual({ harness: { id: 'claude', modelId: 'haiku' }, model: undefined, effort: undefined });
		expect(trigger()).toEqual({ kind: 'webhook' });
		expect(screen.queryByRole('button', { name: 'Model' })).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Remove the coding agent' }));
		expect(last()).toEqual({});
		await list('Model');
		await userEvent.click(await screen.findByRole('menuitemradio', { name: /Two/ }));
		expect(last()).toEqual({ model: { providerId: 'acme', modelId: 'two' } });
		await userEvent.click(screen.getByRole('button', { name: "Use the bot's model" }));
		expect(last()).toEqual({});
	});

	it('leaves the effort of one model when another is picked', async () => {
		show(undefined, { models }, { model: { providerId: 'acme', modelId: 'one' }, effort: 'high' });
		await list('Model');
		await userEvent.click(await screen.findByRole('menuitemradio', { name: /Two/ }));
		expect(last()).toEqual({ model: { providerId: 'acme', modelId: 'two' } });
	});

	it('keeps what the coding agent may do when its model changes', async () => {
		show(undefined, { agents, models }, { harness: { id: 'claude', modelId: 'opus', toolMode: 'coding', effort: 'high' } });
		expect(screen.getByRole('combobox', { name: 'Permissions' })).toHaveTextContent('Ask first');
		await list('Harness');
		await userEvent.click(await screen.findByRole('menuitemradio', { name: /Haiku/ }));
		expect(last().harness).toEqual({ id: 'claude', modelId: 'haiku', toolMode: 'coding' });
	});

	it.each([
		['Ask first', { id: 'claude', toolMode: 'coding' }],
		['Allow edits and commands', { id: 'claude', toolMode: 'auto' }],
	])('lets the coding agent work as picked: %s', async (name, harness) => {
		show(undefined, { agents }, { harness: { id: 'claude' } });
		await choose('Permissions', name);
		expect(last().harness).toEqual(harness);
		await choose('Permissions', "The agent's own");
		expect(last().harness).toEqual({ id: 'claude' });
	});

	it('is not offered for a bot whose tasks have no choice', () => {
		show();
		expect(screen.queryByRole('button', { name: 'Harness' })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Model' })).not.toBeInTheDocument();
	});
});

describe('the line of a task in a list', () => {
	const line = (more: Partial<Parameters<typeof BotTaskRow>[0]>, task: Partial<BotTaskInput> = {}) =>
		show({ kind: 'schedule', cron: '30 7 * * 1-5' }, { onRemove: jest.fn(), ...more }, task);

	it('tells what starts it, or why nothing does', () => {
		const { unmount } = line({});
		expect(screen.getByText('Monday to Friday, 07:30')).toBeInTheDocument();
		unmount();
		const failed = line({ paused: true });
		expect(screen.getByText(/Paused after 3 failed runs in a row/)).toBeInTheDocument();
		failed.unmount();
		line({ paused: true }, { paused: true });
		expect(screen.getByText('Paused. It starts only when you run it.')).toBeInTheDocument();
	});

	it('opens to its settings and can be removed there', async () => {
		const onRemove = jest.fn();
		line({ onRemove });
		expect(screen.queryByLabelText('What to do')).not.toBeInTheDocument();
		await userEvent.click(screen.getByText('File the inbox'));
		expect(screen.getByLabelText('What to do')).toHaveValue('File the inbox');
		await userEvent.click(screen.getByText('Remove task'));
		expect(onRemove).toHaveBeenCalledTimes(1);
	});
});

describe('a trigger in words', () => {
	it.each<[BotTrigger | undefined, string]>([
		[undefined, 'Only when I start it'],
		[{ kind: 'schedule', cron: ' ' }, 'Custom schedule'],
		[{ kind: 'schedule', cron: '5 8 * * 0' }, 'Every week, Sunday, 08:05'],
		[{ kind: 'start' }, 'When the app starts'],
		[{ kind: 'webhook' }, 'When a web request arrives'],
		[{ kind: 'page', url: 'https://example.com/a/b?key=secret', minutes: 5 }, 'When example.com changes'],
		[{ kind: 'page', url: 'exam', minutes: 5 }, 'When Web page changes'],
		[{ kind: 'files', folder: ' inbox ' }, 'When files change in inbox'],
		[{ kind: 'files', folder: '' }, 'When files change in the workspace'],
		[{ kind: 'event' }, 'When another bot ends a task'],
		[{ kind: 'event', bot: 'eve', outcome: 'done' }, 'When Eve finishes a task'],
		[{ kind: 'event', bot: 'eve', outcome: 'failed' }, 'When Eve fails at a task'],
		[{ kind: 'event', bot: 'gone', outcome: 'command' }, 'When another bot ends a command'],
		[{ kind: 'event', bot: 'eve', outcome: 'command', command: 'npm test' }, 'When Eve ends a command with "npm test"'],
		[{ kind: 'task', task: 'eve-news', on: 'end' }, 'When "Read the news" ends'],
		[{ kind: 'task', task: 'own', on: 'start' }, `When "${'x'.repeat(60)}…" starts`],
		[{ kind: 'task', task: 'gone', on: 'end' }, 'When another task ends'],
		[{ kind: 'device', on: 'wake' }, 'When the computer wakes'],
		[{ kind: 'device', on: 'unlock' }, 'When the screen is unlocked'],
		[{ kind: 'device', on: 'online' }, 'When the network comes back'],
		[{ kind: 'device', on: 'battery' }, 'When the computer switches to battery'],
	])('%j reads: %s', (given, words) => {
		expect(describeTrigger(given, [eve], i18next.t, [{ id: 'own', text: 'x'.repeat(80) }])).toBe(words);
	});

	it.each([
		['0 * * * *', { repeat: 'hour' }],
		['5 8 * * *', { repeat: 'day', time: '08:05' }],
		['5 18 * * 1-5', { repeat: 'weekdays', time: '18:05' }],
		['0 9 * * 6', { repeat: 'week', time: '09:00', weekday: '6' }],
		['*/5 * * * *', { repeat: 'custom' }],
		['0 9 1 * *', { repeat: 'custom' }],
		['0 9 * * 1,3', { repeat: 'custom' }],
	])('reads %s back into the choices of the form', (cron, expected) => {
		expect(readSchedule(cron)).toMatchObject(expected);
	});
});
