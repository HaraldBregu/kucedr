import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CommandMenu } from '../../../src/renderer/src/experience/CommandMenu';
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
