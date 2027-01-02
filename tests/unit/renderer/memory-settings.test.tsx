import { act, render, screen, waitFor } from '@testing-library/react';
import { within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import MemoryPage from '../../../src/renderer/src/pages/settings/pages/memory/Page';
import MemoryModelPage from '../../../src/renderer/src/pages/settings/pages/memory/model/Page';

const renderPage = (): ReturnType<typeof render> =>
	render(
		<MemoryRouter>
			<MemoryPage />
		</MemoryRouter>
	);

const mockProvider = { id: 'openai', name: 'OpenAI', baseUrl: 'https://openai.example' };
const mockModel = {
	id: 'model',
	name: 'GPT',
	type: 'llm',
	provider: mockProvider,
	metadata: {
		documentationStatus: 'verified',
		documentationUrl: '',
		inputs: {
			creativity: { type: 'number', title: 'Creativity', default: 0.7 },
		},
	},
};

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../../../src/renderer/src/lib/providers', () => ({
	modelsFor: (capability: string) => (capability === 'llm' ? [mockModel] : []),
	providerIdsFor: (capability: string) => (capability === 'llm' ? [mockProvider.id] : []),
	providerModels: (providerId: string, capability: string) =>
		providerId === mockProvider.id && capability === 'llm' ? [mockModel] : [],
	providers: () => [mockProvider],
}));

const config = {
	enabled: true,
	providerId: 'openai',
	modelId: 'model',
	modelOptions: {},
	memoryType: 'both',
};
const api = {
	getConfig: jest.fn(),
	configure: jest.fn(),
	status: jest.fn(),
	list: jest.fn(),
	read: jest.fn(),
	edit: jest.fn(),
	update: jest.fn(),
	forget: jest.fn(),
	clear: jest.fn(),
	refresh: jest.fn(),
};
const bots = { list: jest.fn(), memories: jest.fn(), forget: jest.fn() };
beforeEach(() => {
	jest.clearAllMocks();
	Object.defineProperty(window, 'bots', { configurable: true, value: bots });
	bots.list.mockResolvedValue([]);
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Object.defineProperty(window, 'memory', { configurable: true, value: api });
	Object.defineProperty(window, 'dataControls', {
		configurable: true,
		value: { listScopes: jest.fn().mockResolvedValue([]) },
	});
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: { listSessions: jest.fn().mockResolvedValue([]) },
	});
	api.getConfig.mockResolvedValue(config);
	api.status.mockResolvedValue({ running: false, lastSuccess: null, error: null, pending: 0 });
	api.list.mockResolvedValue([{ id: 'fact-1', fact: 'Prefers tea' }]);
	api.read.mockResolvedValue('# Notes\nPrefers tea');
	api.configure.mockImplementation(async (value) => value);
	api.edit.mockResolvedValue(undefined);
});

it('shows the selected model and keeps its options on the model page', async () => {
	const { unmount } = renderPage();
	const modelSelect = await screen.findByRole('button', { name: 'settings.memory.model' });
	const heading = screen.getByRole('heading', { name: 'settings.memory.title' });
	expect(modelSelect).toHaveTextContent('GPT');
	expect(screen.queryByRole('spinbutton', { name: 'Creativity' })).not.toBeInTheDocument();
	expect(
		screen.getByRole('link', { name: /settings.memory.model settings.memory.modelDescription/ })
	).toBeInTheDocument();
	expect(heading.closest('header')?.querySelector('svg')).toBeNull();
	unmount();
	render(
		<MemoryRouter>
			<MemoryModelPage />
		</MemoryRouter>
	);
	expect(await screen.findByText('settings.models.details.advancedProperties')).toBeInTheDocument();
	expect(screen.getByRole('spinbutton', { name: 'Creativity' })).toHaveValue(0.7);
	expect(
		screen.queryByRole('button', { name: 'settings.memory.saveSettings' })
	).not.toBeInTheDocument();
});

it('saves independent memory configuration automatically', async () => {
	const user = userEvent.setup();
	renderPage();
	await user.click(await screen.findByRole('switch', { name: 'settings.memory.enabled' }));
	await waitFor(() => expect(api.configure).toHaveBeenCalledWith({ ...config, enabled: false }));
});

it('saves the last position of a switch that is turned back while it is being saved', async () => {
	const user = userEvent.setup();
	let finish: () => void = () => undefined;
	api.configure.mockImplementationOnce((value) => new Promise((resolve) => (finish = () => resolve(value))));
	renderPage();
	const enabled = await screen.findByRole('switch', { name: 'settings.memory.enabled' });
	try {
		await user.click(enabled);
		await waitFor(() => expect(api.configure).toHaveBeenCalledTimes(1));
		await user.click(enabled);
		await waitFor(() => expect(api.configure).toHaveBeenCalledTimes(2));
	} finally {
		await act(async () => finish());
	}
	expect(api.configure.mock.calls).toEqual([[{ ...config, enabled: false }], [config]]);
	expect(enabled).toBeChecked();
});

it('does not show scheduling controls', async () => {
	renderPage();
	await screen.findByRole('button', { name: 'settings.memory.model' });
	expect(screen.queryByText('settings.memory.schedule')).not.toBeInTheDocument();
	expect(screen.queryByText('settings.memory.frequency')).not.toBeInTheDocument();
	expect(screen.queryByText('settings.memory.customCron')).not.toBeInTheDocument();
	expect(screen.queryByText('settings.memory.timezone')).not.toBeInTheDocument();
});

it('lists remembered facts without showing the raw memory file', async () => {
	renderPage();
	expect(await screen.findByText('Prefers tea')).toBeInTheDocument();
	expect(api.read).not.toHaveBeenCalled();
	expect(screen.queryByText('# Notes')).not.toBeInTheDocument();
});

it("lists each bot's memory and deletes one item of it", async () => {
	const user = userEvent.setup();
	bots.list.mockResolvedValue([{ id: 'bot-1', name: 'Alan' }]);
	bots.memories
		.mockResolvedValueOnce([{ id: 'memory-1', fact: 'Deploys on Fridays' }])
		.mockResolvedValue([]);
	bots.forget.mockResolvedValue(undefined);
	renderPage();
	const fact = await screen.findByText('Deploys on Fridays');
	expect(screen.getByText('settings.memory.botRemembered')).toBeInTheDocument();
	let row = fact.parentElement!;
	while (!within(row).queryByRole('button', { name: 'common.delete' })) row = row.parentElement!;
	await user.click(within(row).getByRole('button', { name: 'common.delete' }));
	expect(bots.forget).toHaveBeenCalledWith('bot-1', 'memory-1');
	await waitFor(() => expect(screen.queryByText('Deploys on Fridays')).not.toBeInTheDocument());
});

describe('what the assistant remembers', () => {
	const row = (fact: string): HTMLElement => {
		let found = screen.getByText(fact).parentElement!;
		while (!within(found).queryByRole('button', { name: 'common.delete' })) found = found.parentElement!;
		return found;
	};

	it('is forgotten one item at a time', async () => {
		const user = userEvent.setup();
		api.list.mockResolvedValue([{ id: 'tea', fact: 'Prefers tea' }, { id: 'rome', fact: 'Lives in Rome' }]);
		api.forget.mockResolvedValue(undefined);
		renderPage();
		await screen.findByText('Lives in Rome');
		api.list.mockResolvedValue([{ id: 'tea', fact: 'Prefers tea' }]);
		await user.click(within(row('Lives in Rome')).getByRole('button', { name: 'common.delete' }));
		await waitFor(() => expect(screen.queryByText('Lives in Rome')).not.toBeInTheDocument());
		expect(api.forget.mock.calls).toEqual([['rome']]);
		expect(screen.getByText('Prefers tea')).toBeInTheDocument();
	});

	it('is gone from the page once the memory is purged there, and stays when the purge is called off', async () => {
		const user = userEvent.setup();
		const purge = jest.fn().mockResolvedValue(false);
		Object.assign(window.dataControls, {
			listScopes: jest.fn().mockResolvedValue([{ kind: 'memory' }]),
			previewPurge: jest.fn().mockResolvedValue({ confirmationId: 'seen-1' }),
			purge,
		});
		renderPage();
		await screen.findByText('Prefers tea');
		const button = screen.getByRole('button', { name: 'settings.dataControls.purge' });
		await waitFor(() => expect(button).toBeEnabled());
		await user.click(button);
		await waitFor(() => expect(purge).toHaveBeenCalledWith({ kind: 'memory' }, 'seen-1'));
		await waitFor(() => expect(button).toBeEnabled());
		expect(screen.getByText('Prefers tea')).toBeInTheDocument();

		purge.mockImplementation(async () => {
			api.list.mockResolvedValue([]);
			return true;
		});
		await user.click(button);
		expect(await screen.findByText('settings.memory.rememberedEmpty')).toBeInTheDocument();
		expect(screen.queryByText('Prefers tea')).not.toBeInTheDocument();
	});

	it('is corrected, and stays as it was when that is refused', async () => {
		const user = userEvent.setup();
		api.list.mockResolvedValue([{ id: 'rome', fact: 'Lives in Rome' }]);
		api.update.mockRejectedValueOnce(new Error('The memory is empty.')).mockResolvedValue(undefined);
		renderPage();
		await screen.findByText('Lives in Rome');
		await user.click(within(row('Lives in Rome')).getByRole('button', { name: 'common.edit' }));
		const field = within(await screen.findByRole('dialog')).getByRole('textbox');
		expect(field).toHaveValue('Lives in Rome');
		await user.clear(field);
		await user.keyboard('{Enter}');
		expect(await screen.findByText('The memory is empty.')).toBeInTheDocument();
		await user.type(field, 'Lives in Milan{Enter}');
		await waitFor(() => expect(api.update).toHaveBeenLastCalledWith('rome', 'Lives in Milan'));
	});

	it('is kept apart from what is no longer true', async () => {
		api.list.mockResolvedValue([
			{ id: 'milan', fact: 'Lives in Milan' },
			{ id: 'rome', fact: 'Lives in Rome', retiredAt: '2026-12-20T00:00:00.000Z', replacedBy: 'Lives in Milan' },
		]);
		renderPage();
		const retired = (await screen.findByText('settings.memory.retired')).closest('section')!;
		expect(within(retired).getByText('Lives in Rome')).toBeInTheDocument();
		expect(within(retired).queryByText('Lives in Milan')).not.toBeInTheDocument();
	});
});
