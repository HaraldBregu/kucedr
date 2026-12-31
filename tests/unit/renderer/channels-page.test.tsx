import { useEffect, useState } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter, matchPath, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import { ResizablePanelGroup } from '../../../src/renderer/src/components/ui/resizable';
import { ChannelsPanel } from '../../../src/renderer/src/pages/channels/Panel';
import { ChannelsWindow } from '../../../src/renderer/src/pages/channels/Window';
import type { ChannelInfo, ChannelsState } from '../../../src/shared/channel';

// Without sizes every press counts as a drag of a divider, which takes the press away from what is under it.
jest.mock('../../../src/renderer/src/components/ui/resizable', () => {
	const Plain = ({ children }: { children?: React.ReactNode }): React.JSX.Element => <div>{children}</div>;
	return { ResizablePanelGroup: Plain, ResizablePanel: Plain, ResizableHandle: () => null };
});
jest.mock('../../../src/renderer/src/pages/tasks/Session', () => ({ TaskSession: ({ sessionId }: { sessionId: string }) => <p>session {sessionId}</p> }));

const master: ChannelInfo = {
	id: 'telegram',
	plugin: 'telegram',
	title: 'Telegram',
	description: 'Talk from Telegram.',
	version: '1.1.0',
	hosts: ['api.telegram.org'],
	setup: 'https://core.telegram.org/bots',
	settings: [{ key: 'token', title: 'Bot token', secret: true, required: true, set: true }],
	enabled: true,
	state: 'ready',
	account: '@kucedr_bot',
	links: [],
	picks: {},
};
const added: ChannelInfo = { ...master, id: 'telegram:x1', account: '@ada_bot', links: [{ sender: '77', name: 'Harald', since: '2026-12-20T10:00:00.000Z' }] };
const bots = [
	{ id: 'ada', name: 'Ada', workspace: 'Personal' },
	{ id: 'linus', name: 'Linus', workspace: 'Work' },
];
const app = {
	channelsState: jest.fn(),
	channelsEnable: jest.fn(),
	channelsCode: jest.fn(),
	channelsUnlink: jest.fn(),
	channelsRemove: jest.fn(),
	channelsAdd: jest.fn(),
	channelsBot: jest.fn(),
	channelsPicks: jest.fn(),
	openExternalUrl: jest.fn(),
};
const saveSettings = jest.fn();
const listSessions = jest.fn();
let changed: () => void;

const show = (...channels: ChannelInfo[]): ChannelsState => {
	const state = { channels, bots };
	app.channelsState.mockResolvedValue(state);
	return state;
};

function Place(): React.JSX.Element {
	return <p data-testid="place">{useLocation().pathname}</p>;
}

const open = async (): Promise<ReturnType<typeof userEvent.setup>> => {
	const user = userEvent.setup();
	render(
		<MemoryRouter initialEntries={['/home']}>
			<ChannelsWindow />
			<Place />
		</MemoryRouter>
	);
	await screen.findByRole('heading', { name: 'Channels' });
	return user;
};

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	const state = show(master);
	for (const call of Object.values(app)) if (call !== app.channelsState) call.mockReset().mockResolvedValue(state);
	app.channelsCode.mockResolvedValue('ABCD-1234');
	saveSettings.mockReset().mockResolvedValue(undefined);
	listSessions.mockReset().mockResolvedValue([]);
	Object.assign(window, {
		app: {
			...app,
			getZoomFactor: jest.fn().mockResolvedValue(1),
			onZoomFactorChanged: () => () => undefined,
			onChannelsChanged: (listen: () => void) => {
				changed = listen;
				return () => undefined;
			},
		},
		plugins: { saveSettings },
		win: {
			zoom: jest.fn(),
			isFullScreen: jest.fn().mockResolvedValue(false),
			isMaximized: jest.fn().mockResolvedValue(false),
			onFullScreenChange: () => () => undefined,
			onMaximizeChange: () => () => undefined,
		},
		agent: { listSessions, onSessionsChanged: () => () => undefined, viewSession: jest.fn().mockResolvedValue(undefined) },
		skills: { list: jest.fn().mockResolvedValue([{ id: 'a', name: 'writer', manifest: {} }, { id: 'b', name: 'reviewer', manifest: {} }]) },
		mcp: {
			registry: jest.fn().mockResolvedValue({ servers: [{ id: 'mail', data: { name: 'Mail' } }] }),
			catalog: jest.fn().mockResolvedValue({ tools: ['list', 'send'] }),
		},
		coding: {
			listHarnesses: jest.fn().mockResolvedValue([{ id: 'codex', name: 'Codex', features: {} }]),
			listModels: jest.fn().mockResolvedValue({ providers: [{ configured: true, models: [{ id: 'fast', name: 'Fast' }] }] }),
			getSettings: jest.fn().mockResolvedValue({ modelId: '' }),
			onAccountChanged: () => () => undefined,
		},
		provider: { list: jest.fn().mockResolvedValue([]) },
	});
});

describe('settings of a channel', () => {
	it('can be switched on only once every required setting is saved', async () => {
		show({ ...master, enabled: false, state: 'off', settings: [{ ...master.settings[0], set: false }] });
		await open();
		expect(await screen.findByRole('switch', { name: 'Switch Telegram @kucedr_bot on' })).toHaveAttribute('aria-disabled', 'true');
		expect(screen.getByText(/Save the settings below, then switch it on/)).toBeInTheDocument();
	});

	it('hides a secret, trims it and starts a running channel again with the new one', async () => {
		const user = await open();
		expect(await screen.findByText(/It contacts api\.telegram\.org/)).toBeInTheDocument();
		expect(screen.queryByLabelText('Bot token')).not.toBeInTheDocument();
		await user.click(screen.getByRole('button', { name: 'Change' }));
		const field = screen.getByLabelText('Bot token');
		expect(field).toHaveAttribute('type', 'password');
		expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
		await user.type(field, ' 123:abc {Enter}');
		await waitFor(() => expect(app.channelsEnable).toHaveBeenCalledWith('telegram', true));
		expect(saveSettings).toHaveBeenCalledWith('telegram', 'token', '123:abc');
		await waitFor(() => expect(screen.queryByLabelText('Bot token')).not.toBeInTheDocument());
	});

	it('does not switch a channel on that was off when a setting is saved', async () => {
		show({ ...master, enabled: false, state: 'off', settings: [{ ...master.settings[0], set: false }] });
		const user = await open();
		await user.type(await screen.findByLabelText('Bot token'), '123:abc');
		await user.click(screen.getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(saveSettings).toHaveBeenCalled());
		expect(app.channelsEnable).not.toHaveBeenCalled();
	});

	it('keeps the typed value and says why it could not be saved', async () => {
		saveSettings.mockRejectedValue(new Error('The keys are locked.'));
		show({ ...master, settings: [{ ...master.settings[0], set: false }] });
		const user = await open();
		await user.type(await screen.findByLabelText('Bot token'), '123:abc');
		await user.click(screen.getByRole('button', { name: 'Save' }));
		expect(await screen.findByText('The keys are locked.')).toBeInTheDocument();
		expect(screen.getByLabelText('Bot token')).toHaveValue('123:abc');
		expect(app.channelsEnable).not.toHaveBeenCalled();
	});
});

describe('linked phones', () => {
	it('get a code only while the channel is connected', async () => {
		show({ ...master, state: 'starting' });
		await open();
		expect(await screen.findByRole('button', { name: 'Get a code' })).toBeDisabled();
		expect(screen.getByText('Once the channel is connected, get a code here to link your phone.')).toBeInTheDocument();
	});

	it('take the code off the screen once one is linked', async () => {
		const user = await open();
		expect(await screen.findByText(/No phone is linked yet, so @kucedr_bot answers nobody/)).toBeInTheDocument();
		await user.click(screen.getByRole('button', { name: 'Get a code' }));
		expect(await screen.findByText(/send \/link ABCD-1234 to @kucedr_bot/)).toBeInTheDocument();
		show({ ...master, links: added.links });
		act(() => changed());
		expect(await screen.findByText('Harald')).toBeInTheDocument();
		expect(screen.queryByText(/ABCD-1234/)).not.toBeInTheDocument();
	});

	it('take the code off the screen when its ten minutes are over', async () => {
		await open();
		const button = await screen.findByRole('button', { name: 'Get a code' });
		jest.useFakeTimers();
		try {
			await act(async () => button.click());
			expect(screen.getByText(/ABCD-1234/)).toBeInTheDocument();
			act(() => void jest.advanceTimersByTime(10 * 60_000 - 1));
			expect(screen.getByText(/ABCD-1234/)).toBeInTheDocument();
			act(() => void jest.advanceTimersByTime(1));
			expect(screen.queryByText(/ABCD-1234/)).not.toBeInTheDocument();
		} finally {
			jest.useRealTimers();
		}
	});

	it('are shut out one by one', async () => {
		show({ ...master, links: [...added.links, { sender: '88', name: 'Other', since: '2026-12-21T10:00:00.000Z' }] });
		const user = await open();
		const row = (await screen.findByText('Other')).closest<HTMLElement>('[data-slot="bot-row"]')!;
		await user.click(within(row).getByRole('button', { name: 'Unlink' }));
		expect(app.channelsUnlink).toHaveBeenCalledWith('telegram', '88');
	});
});

describe('a channel added to a chat app', () => {
	it('answers nobody until a bot is picked, and has no tools of its own to pick', async () => {
		show(added);
		await open();
		expect(await screen.findByText('Pick the bot that answers in this channel. Until then it answers nobody.')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Allowed tools' })).not.toBeInTheDocument();
		expect(screen.queryByText('Harness')).not.toBeInTheDocument();
	});

	it('cannot take a bot that another channel of the same chat app talks to', async () => {
		show({ ...added, bot: bots[0] }, { ...added, id: 'telegram:x2', account: '@linus_bot' });
		const user = await open();
		await user.click(await screen.findByRole('button', { name: /@linus_bot/ }));
		await user.click(await screen.findByRole('combobox', { name: 'Bot' }));
		expect(await screen.findByRole('option', { name: 'Ada' })).toHaveAttribute('aria-disabled', 'true');
		await user.click(screen.getByRole('option', { name: 'Linus' }));
		await waitFor(() => expect(app.channelsBot).toHaveBeenCalledWith('telegram:x2', 'linus'));
	});

	it('is removed by its own id; the first channel of a chat app cannot be', async () => {
		show(master, added);
		const user = await open();
		await screen.findByRole('button', { name: 'Get a code' });
		expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
		await user.click(screen.getAllByRole('button', { name: /^Telegram/ })[1]);
		await user.click(await screen.findByRole('button', { name: 'Remove' }));
		expect(app.channelsRemove).toHaveBeenCalledWith('telegram:x1');
	});
});

describe('what the chat of the assistant may use', () => {
	it('is everything until something is taken away, and other picks stay', async () => {
		show({ ...master, picks: { model: { providerId: 'openai', modelId: 'gpt' } } });
		const user = await open();
		const skills = await screen.findByRole('button', { name: 'Skills' });
		await waitFor(() => expect(skills).toHaveTextContent('2 of 2'));
		await user.click(skills);
		await user.click(await screen.findByRole('menuitem', { name: 'writer' }));
		expect(app.channelsPicks).toHaveBeenLastCalledWith('telegram', { model: { providerId: 'openai', modelId: 'gpt' }, skills: ['reviewer'] });
	});

	it('remembers the tools it goes without, and gives them back', async () => {
		show({ ...master, picks: { without: ['bash'] } });
		const user = await open();
		await user.click(await screen.findByRole('button', { name: 'Allowed tools' }));
		await user.type(await screen.findByRole('textbox', { name: 'Search' }), 'Execute command');
		await user.click(await screen.findByRole('menuitem', { name: 'Execute command' }));
		expect(app.channelsPicks).toHaveBeenLastCalledWith('telegram', { without: [] });
	});

	it('offers the bot tool whole, since its single functions belong to bots', async () => {
		const user = await open();
		await user.click(await screen.findByRole('button', { name: 'Allowed tools' }));
		await user.type(await screen.findByRole('textbox', { name: 'Search' }), 'bot');
		await user.click(await screen.findByRole('menuitem', { name: 'Bot' }));
		expect(app.channelsPicks).toHaveBeenLastCalledWith('telegram', { without: ['bot'] });
		for (const name of ['Create bot', 'Change bot', 'Delete bot', 'Send task to bot']) expect(screen.queryByRole('menuitem', { name })).not.toBeInTheDocument();
	});

	it('leaves out one MCP tool of all', async () => {
		const user = await open();
		await user.click(await screen.findByRole('button', { name: 'MCP tools' }));
		await user.click(await screen.findByRole('menuitem', { name: 'send' }));
		expect(app.channelsPicks).toHaveBeenLastCalledWith('telegram', { mcp: ['mcp__mail__list'] });
	});

	it('answers on a coding agent in place of the model, with the same picks', async () => {
		show({ ...master, picks: { model: { providerId: 'openai', modelId: 'gpt' }, without: ['bash'] } });
		const user = await open();
		await waitFor(() => expect(screen.getByRole('button', { name: 'Harness' })).toBeEnabled());
		await user.click(screen.getByRole('button', { name: 'Harness' }));
		await user.click(await screen.findByRole('menuitemradio', { name: /Fast/ }));
		expect(app.channelsPicks).toHaveBeenLastCalledWith('telegram', { without: ['bash'], harness: { id: 'codex', modelId: 'fast' } });
	});
});

describe('chats of a channel', () => {
	const chat = (id: string, channelId: string, at: number): Record<string, unknown> => ({ id, title: id, createdAtMs: at, lastMessageAtMs: at, category: 'main', channelId });

	it('shows the newest of any workspace open, the older folded, and none of another channel', async () => {
		listSessions.mockImplementation(async (_all?: boolean, elsewhere?: boolean) =>
			elsewhere ? [chat('newest', 'telegram', 3)] : [chat('older', 'telegram', 1), chat('foreign', 'telegram:x1', 9)]
		);
		const user = await open();
		expect(await screen.findByText('session newest')).toBeInTheDocument();
		expect(screen.queryByText('session older')).not.toBeInTheDocument();
		expect(screen.queryByText('session foreign')).not.toBeInTheDocument();
		await user.click(screen.getByRole('button', { name: new Date(1).toLocaleString() }));
		expect(await screen.findByText('session older')).toBeInTheDocument();
	});

	it('says so when there is none', async () => {
		await open();
		expect(await screen.findByText('No chats yet')).toBeInTheDocument();
	});
});

describe('the page of a channel', () => {
	let go: NavigateFunction;

	function Page(): React.JSX.Element {
		const [list, setList] = useState<HTMLDivElement | null>(null);
		const channel = matchPath('/channels/:channelId', useLocation().pathname)?.params.channelId;
		const navigate = useNavigate();
		useEffect(() => void (go = navigate));
		return (
			<>
				<div ref={setList} />
				<ResizablePanelGroup>{channel && <ChannelsPanel list={list} title={null} picked={channel} />}</ResizablePanelGroup>
				<Place />
			</>
		);
	}

	const openPage = async (): Promise<void> => {
		show(added);
		render(
			<MemoryRouter initialEntries={['/channels/telegram:x1']}>
				<Page />
			</MemoryRouter>
		);
		expect(await screen.findByRole('switch', { name: 'Switch Telegram @ada_bot on' })).toBeInTheDocument();
	};

	afterEach(() => {
		window.location.hash = '';
	});

	it('goes home once the channel is removed', async () => {
		await openPage();
		show();
		act(() => changed());
		await waitFor(() => expect(screen.getByTestId('place')).toHaveTextContent('/home'));
	});

	it('stays under Settings when the channel is removed there, and goes home once they close', async () => {
		await openPage();
		window.location.hash = '#/settings/channels';
		show();
		act(() => changed());
		await waitFor(() => expect(screen.queryByRole('switch')).not.toBeInTheDocument());
		expect(screen.getByTestId('place')).toHaveTextContent('/channels/telegram:x1');

		window.location.hash = '#/channels/telegram:x1';
		await act(async () => go('/channels/telegram:x1', { replace: true }));
		expect(screen.getByTestId('place')).toHaveTextContent('/home');
	});
});

it('sends to the plugins when no chat app is installed', async () => {
	show();
	const user = await open();
	await user.click((await screen.findAllByRole('button', { name: 'Open plugins' }))[0]);
	expect(screen.getByTestId('place')).toHaveTextContent('/settings/plugins');
});
