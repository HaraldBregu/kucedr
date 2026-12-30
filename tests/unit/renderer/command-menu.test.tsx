import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { CommandMenu } from '../../../src/renderer/src/experience/CommandMenu';
import { useKept } from '../../../src/renderer/src/hooks/kept';
import { APP_EVENTS } from '../../../src/renderer/src/lib/events';
import { active } from '../../../src/renderer/src/spaces/active';
import en from '../../../resources/i18n/en/main.json';
import italian from '../../../resources/i18n/it/main.json';

jest.mock('react-i18next', () => ({
	useTranslation: () => ({
		t: (key: string): string =>
			({
				'command.label': 'Route search',
				'command.placeholder': 'Search routes and settings...',
				'command.empty': 'No matching route or setting.',
				'command.categories.routes': 'Routes',
				'command.categories.other': 'Other',
				'command.routes.home.title': 'Home',
				'command.routes.home.description': 'Chat with Kucedr',
				'command.routes.settings.title': 'Settings',
				'command.routes.settings.description': 'Configure Kucedr',
			})[key] ?? key,
	}),
}));

class ResizeObserverMock {
	observe = jest.fn();
	unobserve = jest.fn();
	disconnect = jest.fn();
}

Object.defineProperty(globalThis, 'ResizeObserver', {
	configurable: true,
	value: ResizeObserverMock,
});

Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
	configurable: true,
	value: jest.fn(),
});

Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
	configurable: true,
	value: jest.fn(),
});

let emitShortcut: (shortcut: string) => void = () => undefined;

beforeEach(() => {
	Object.assign(window, {
		plugins: { list: jest.fn().mockResolvedValue([]) },
		apps: { list: jest.fn().mockResolvedValue([]) },
		agent: { listWorkspaceFiles: jest.fn().mockResolvedValue([]) },
		app: {
			onShortcut: jest.fn((callback: (shortcut: string) => void) => {
				emitShortcut = callback;
				return () => undefined;
			}),
		},
	});
});

it.each(['/home', '/home/session/1', '/workspace', '/settings'])(
	'opens command search on %s',
	(path) => {
		render(
			<MemoryRouter initialEntries={[path]}>
				<CommandMenu />
			</MemoryRouter>
		);

		act(() => emitShortcut('commandMenu'));

		expect(screen.getByPlaceholderText('Search routes and settings...')).toBeInTheDocument();
	}
);

it('shows controlled command search on Workspace', () => {
	render(
		<MemoryRouter initialEntries={['/workspace']}>
			<CommandMenu open />
		</MemoryRouter>
	);

	expect(screen.getByPlaceholderText('Search routes and settings...')).toBeInTheDocument();
});

it.each(['/start', '/homepage', '/settings-old'])('does not open command search on %s', (path) => {
	render(
		<MemoryRouter initialEntries={[path]}>
			<CommandMenu />
		</MemoryRouter>
	);

	act(() => emitShortcut('commandMenu'));

	expect(screen.queryByPlaceholderText('Search routes and settings...')).not.toBeInTheDocument();
});

it('opens Settings with the settings shortcut', () => {
	render(
		<MemoryRouter initialEntries={['/home']}>
			<CommandMenu />
			<Routes>
				<Route path="/home" element={null} />
				<Route path="/settings/general" element={<p>Settings</p>} />
			</Routes>
		</MemoryRouter>
	);

	act(() => emitShortcut('settings'));

	expect(screen.getByText('Settings')).toBeInTheDocument();
});

it('groups real routes using the command menu layout', () => {
	render(
		<MemoryRouter initialEntries={['/home']}>
			<CommandMenu open />
		</MemoryRouter>
	);

	expect(screen.getByText('Home')).toBeInTheDocument();
	expect(screen.getByText('Routes')).toBeInTheDocument();
	expect(screen.getByText('Settings')).toBeInTheDocument();
	expect(screen.getByText('/settings/account')).toBeInTheDocument();
});

it('includes every canonical static settings subpage', () => {
	render(
		<MemoryRouter initialEntries={['/home']}>
			<CommandMenu open />
		</MemoryRouter>
	);

	for (const path of [
		'/settings/services',
		'/settings/voice/history',
		'/settings/voice/tools',
		'/settings/tasks/history',
		'/settings/tasks/tools',
		'/settings/agent/tools',
		'/settings/agent/mcp-tools',
		'/settings/agent/chathistory',
		'/settings/agent/permissions',
	]) {
		expect(screen.getByText(path)).toBeInTheDocument();
	}
	expect(screen.queryByText('/settings/channels/configuration')).not.toBeInTheDocument();
	expect(screen.queryByText('/settings/channels/channelDetail/telegram')).not.toBeInTheDocument();
});

it('provides complete English and Italian command translations', () => {
	for (const resource of [en, italian]) {
		expect(resource.command).toEqual({
			label: expect.any(String),
			placeholder: expect.any(String),
			empty: expect.any(String),
			emptyCategory: expect.any(String),
			suggestions: expect.any(String),
			settings: expect.any(String),
			categories: {
				all: expect.any(String),
				files: expect.any(String),
				routes: expect.any(String),
				apps: expect.any(String),
				plugins: expect.any(String),
				models: expect.any(String),
				other: expect.any(String),
			},
			routes: {
				home: { title: expect.any(String), description: expect.any(String) },
				settings: { title: expect.any(String), description: expect.any(String) },
			},
		});
	}
	expect(italian.command.routes.settings.title).toBe('Impostazioni');
});

describe('the browser keys', () => {
	const Place = (): React.JSX.Element => <p data-testid="place">{useLocation().pathname}</p>;
	const show = async (path: string): Promise<void> => {
		Object.assign(window, { browserPane: { state: jest.fn().mockResolvedValue({ tabs: [{}] }), command: jest.fn() } });
		render(
			<MemoryRouter initialEntries={[path]}>
				<CommandMenu />
				<Place />
			</MemoryRouter>
		);
		await act(async () => emitShortcut('browserAddress'));
	};
	afterEach(() => {
		active.id = 'default';
		sessionStorage.clear();
	});

	it.each(['/home', '/bots/ada/one', '/tasks/news/one', '/channels/telegram/one', '/workspace'])('open the browser beside what is shown on %s', async (path) => {
		sessionStorage.setItem('home-browser-hidden', 'true');
		const asked = jest.fn();
		window.addEventListener(APP_EVENTS.showBrowser, asked);
		await show(path);
		window.removeEventListener(APP_EVENTS.showBrowser, asked);
		expect(screen.getByTestId('place')).toHaveTextContent(path);
		expect(asked).toHaveBeenCalledTimes(1);
		expect(sessionStorage.getItem('home-browser-hidden')).toBe('true');
	});

	it('go to the chat from a page without a browser, which shows it though it was hidden there, in this workspace only', async () => {
		active.id = 'work';
		sessionStorage.setItem('home-browser-hidden', 'true');
		sessionStorage.setItem('home-browser-hidden@work', 'true');
		await show('/settings/general');
		expect(screen.getByTestId('place')).toHaveTextContent('/home');
		expect(sessionStorage.getItem('home-browser-hidden@work')).toBeNull();
		expect(sessionStorage.getItem('home-browser-hidden')).toBe('true');
	});
});

it('keeps what a page remembers until the window closes for its workspace only', () => {
	const kept = (workspace: string) => {
		active.id = workspace;
		return renderHook(() => useKept('home-browser-hidden', false));
	};
	const first = kept('work');
	act(() => first.result.current[1](true));
	first.unmount();
	expect(kept('default').result.current[0]).toBe(false);
	expect(kept('work').result.current[0]).toBe(true);
	active.id = 'default';
	sessionStorage.clear();
});

describe('files in command search', () => {
	const file = (path: string): object => ({ type: 'file', name: path.split('/').at(-1), path });
	const Place = (): React.JSX.Element => {
		const { pathname, search } = useLocation();
		return <p data-testid="place">{`${pathname}${search}`}</p>;
	};
	const search = async (text: string): Promise<ReturnType<typeof userEvent.setup>> => {
		jest.mocked(window.agent.listWorkspaceFiles).mockResolvedValue([
			{ type: 'directory', name: 'invoices', path: 'invoices', children: [file('invoices/march & april.pdf'), { type: 'directory', name: '2026', path: 'invoices/2026', children: [file('invoices/2026/total.xlsx')] }] },
			file('notes.md'),
			file('my invoices.txt'),
		] as never);
		const user = userEvent.setup();
		render(
			<MemoryRouter initialEntries={['/home']}>
				<CommandMenu open />
				<Place />
			</MemoryRouter>
		);
		await user.type(screen.getByPlaceholderText('Search routes and settings...'), text);
		return user;
	};
	const shown = (): (string | undefined)[] =>
		screen.getAllByRole('option').map((option) => option.textContent ?? undefined).filter((text) => /\.(pdf|xlsx|md|txt)/.test(text ?? ''));

	it('are found by a folder of their path, after those with it in their name', async () => {
		await search('invoices');
		expect(await screen.findByText('total.xlsx')).toBeInTheDocument();
		expect(shown()[0]).toBe('my invoices.txt');
		expect(shown().sort()).toEqual(['march & april.pdfinvoices/', 'my invoices.txt', 'total.xlsxinvoices/2026/']);
	});

	it('show the best match also when more files match than are listed', async () => {
		jest.mocked(window.agent.listWorkspaceFiles).mockResolvedValue([
			{ type: 'directory', name: 'invoices', path: 'invoices', children: Array.from({ length: 80 }, (_, index) => file(`invoices/${index}.pdf`)) },
			file('invoices.md'),
		] as never);
		render(
			<MemoryRouter initialEntries={['/home']}>
				<CommandMenu open />
			</MemoryRouter>
		);
		await userEvent.setup().type(screen.getByPlaceholderText('Search routes and settings...'), 'invoices');
		expect(await screen.findByText('invoices.md')).toBeInTheDocument();
		expect(shown().length).toBeLessThan(81);
	});

	it('are found by a folder and a part of the name together, and open in the workspace', async () => {
		const user = await search('invoices march');
		expect(shown()).toEqual(['march & april.pdfinvoices/']);
		await user.click(screen.getByText('march & april.pdf'));
		expect(screen.getByTestId('place')).toHaveTextContent('/workspace?file=invoices%2Fmarch+%26+april.pdf');
	});
});
