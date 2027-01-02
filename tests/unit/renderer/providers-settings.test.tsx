import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ProvidersPage from '../../../src/renderer/src/pages/settings/pages/providers/Page';
import { databaseCatalog } from '../../../src/renderer/src/pages/settings/pages/providers/database';
import {
	actionableProviderCatalog,
	actionableSearchCatalog,
} from '../../../src/renderer/src/pages/start/setupConstants';

jest.mock('react-i18next', () => {
	const translations: Record<string, string> = {
		'settings.tabs.providers': 'Providers',
		'settings.providers.description': 'Connect providers and configure models.',
		'settings.overview.groups.mlModels': 'Models',
		'settings.providers.localModels.title': 'Local models',
		'settings.providers.localModels.model': 'Custom provider',
		'settings.providers.localModels.compatibility': 'OpenAI-compatible API',
		'settings.providers.localModels.url': 'URL',
		'settings.providers.localModels.token': 'API key',
		'settings.providers.localModels.connect': 'Connect',
		'settings.providers.localModels.edit': 'Edit Custom provider',
		'settings.modelServices.localModels': 'Local models',
		'settings.providers.configured': 'Configured',
		'settings.providers.notConfigured': 'Not configured',
		'settings.tabs.databases': 'Database',
		'settings.providers.emptyDatabaseTitle': 'No database providers',
		'settings.providers.emptyDatabaseDescription':
			'Enable a database in Plugins to configure it here.',
		'settings.providers.customProvider': 'Custom provider',
		'settings.providers.options': 'Options for {{name}}',
		'settings.providers.editApiKey': 'Edit API key',
		'settings.providers.reset': 'Reset',
		'settings.providers.search': 'Search',
		'common.save': 'Save',
	};
	const t = (key: string, options?: Record<string, string>): string =>
		(translations[key] ?? options?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_, name: string) => options?.[name] ?? '');
	return { useTranslation: () => ({ t }) };
});

jest.mock('../../../src/renderer/src/pages/settings/pages/providers/database', () => ({
	databaseCatalog: jest.fn(),
}));

jest.mock('../../../src/renderer/src/pages/start/setupConstants', () => ({
	actionableProviderCatalog: jest.fn(),
	actionableSearchCatalog: jest.fn(),
	getErrorMessage: (error: unknown, fallback: string) =>
		error instanceof Error ? error.message : fallback,
}));

jest.mock('../../../src/renderer/src/lib/providers', () => ({
	mcps: () => [],
	modelsFor: () => ['openai', 'qwen', 'anthropic', 'deepseek'].map((id) => ({ provider: { id } })),
	providers: () => [],
}));

jest.mock('../../../src/renderer/src/contexts/AuthContext', () => ({
	useAuth: () => ({ state: { status: 'signedOut' }, localOnly: false }),
}));

const qwenBaseUrl = {
	title: 'Workspace URL',
	pattern: '^https://[^/]+\\.(ap-southeast-1|cn-beijing|cn-hongkong)\\.maas\\.aliyuncs\\.com/',
	errorMessage: 'Enter a Qwen workspace URL for Singapore, Beijing, or Hong Kong.',
};

beforeEach(() => {
	jest.mocked(actionableProviderCatalog).mockReturnValue([
		{
			id: 'openai',
			name: 'OpenAI',
			capabilities: 'AI provider',
			supported: true,
			apiConfigurationUrl: 'https://platform.openai.com/api-keys',
		},
	]);
	jest
		.mocked(actionableSearchCatalog)
		.mockReturnValue([{ id: 'brave', name: 'Brave', capabilities: 'Web search', supported: true }]);
	jest.mocked(databaseCatalog).mockReturnValue([
		{
			id: 'pinecone',
			name: 'Pinecone',
			capabilities: 'Vector database',
			supported: true,
			apiConfigurationUrl: 'https://app.pinecone.io',
		},
	]);
	Object.defineProperty(window, 'app', {
		configurable: true,
		value: { openExternalUrl: jest.fn().mockResolvedValue(undefined) },
	});
	Object.defineProperty(window, 'provider', {
		configurable: true,
		value: {
			listEnabledPlugins: jest
				.fn()
				.mockResolvedValue({ database: ['pinecone/pinecone'], storage: [] }),
			list: jest.fn().mockResolvedValue([]),
			set: jest.fn().mockResolvedValue({ id: 'pinecone', apiKey: 'database-secret' }),
			remove: jest.fn().mockResolvedValue(undefined),
			listCustomModels: jest.fn().mockResolvedValue(['llama3.2:3b', 'qwen3:8b']),
		},
	});
	Object.defineProperty(window, 'search', {
		configurable: true,
		value: {
			listProviders: jest.fn().mockResolvedValue([]),
			getSettings: jest.fn().mockResolvedValue({
				engineId: null,
				configured: { brave: false, tavily: false },
			}),
			saveEngine: jest.fn().mockResolvedValue({
				engineId: 'brave',
				configured: { brave: true, tavily: false },
			}),
			removeEngine: jest.fn().mockResolvedValue({
				engineId: null,
				configured: { brave: false, tavily: false },
			}),
		},
	});
	Object.defineProperty(window, 'mcp', {
		configurable: true,
		value: { list: jest.fn().mockResolvedValue({}) },
	});
});

describe('Providers settings', () => {
	it('rejects an unrelated Qwen gateway before saving credentials', async () => {
		jest
			.mocked(actionableProviderCatalog)
			.mockReturnValue([
				{ id: 'qwen', name: 'Qwen', capabilities: 'AI provider', supported: true, baseUrlSetting: qwenBaseUrl },
			]);
		const user = userEvent.setup();
		render(
			<MemoryRouter>
				<ProvidersPage section="models" />
			</MemoryRouter>
		);
		await user.type(await screen.findByLabelText('Workspace URL'), 'https://wrong.example.com');
		await user.type(screen.getByLabelText('Qwen API key'), 'key');
		await user.click(screen.getByRole('button', { name: 'Save' }));
		expect(
			await screen.findByText('Enter a Qwen workspace URL for Singapore, Beijing, or Hong Kong.')
		).toBeInTheDocument();
		expect(window.provider.set).not.toHaveBeenCalled();
	});
	it('saves a Qwen workspace gateway with the API key', async () => {
		jest
			.mocked(actionableProviderCatalog)
			.mockReturnValue([
				{ id: 'qwen', name: 'Qwen', capabilities: 'AI provider', supported: true, baseUrlSetting: qwenBaseUrl },
			]);
		const user = userEvent.setup();
		render(
			<MemoryRouter>
				<ProvidersPage section="models" />
			</MemoryRouter>
		);
		const workspace = await screen.findByLabelText('Workspace URL');
		await user.type(
			workspace,
			' https://my-workspace.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1 '
		);
		await user.type(screen.getByLabelText('Qwen API key'), ' saved-key ');
		await user.click(screen.getByRole('button', { name: 'Save' }));
		await waitFor(() =>
			expect(window.provider.set).toHaveBeenCalledWith({
				id: 'qwen',
				kind: 'models',
				apiKey: 'saved-key',
				baseUrl: 'https://my-workspace.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1',
			})
		);
		expect(screen.queryByLabelText('Workspace URL')).not.toBeInTheDocument();
	});

	it('preserves the saved Qwen workspace URL when canceling an edit', async () => {
		jest
			.mocked(actionableProviderCatalog)
			.mockReturnValue([
				{ id: 'qwen', name: 'Qwen', capabilities: 'AI provider', supported: true, baseUrlSetting: qwenBaseUrl },
			]);
		const baseUrl = 'https://saved-workspace.cn-beijing.maas.aliyuncs.com/compatible-mode/v1';
		jest
			.mocked(window.provider.list)
			.mockResolvedValue([{ id: 'qwen', name: 'Qwen', saved: true, baseUrl }]);
		const user = userEvent.setup();
		render(
			<MemoryRouter>
				<ProvidersPage section="models" />
			</MemoryRouter>
		);
		await user.click(await screen.findByRole('button', { name: 'Options for Qwen' }));
		await user.click(await screen.findByRole('menuitem', { name: 'Edit API key' }));
		expect(screen.getByLabelText('Workspace URL')).toHaveValue(baseUrl);
		await user.clear(screen.getByLabelText('Workspace URL'));
		await user.type(screen.getByLabelText('Workspace URL'), 'https://wrong.example.com');
		await user.click(screen.getByRole('button', { name: 'common.cancel' }));
		await user.click(screen.getByRole('button', { name: 'Options for Qwen' }));
		await user.click(await screen.findByRole('menuitem', { name: 'Edit API key' }));
		expect(screen.getByLabelText('Workspace URL')).toHaveValue(baseUrl);
		expect(window.provider.set).not.toHaveBeenCalled();
	});
	it('removes the settings shell padding when embedded', () => {
		const { container } = render(
			<MemoryRouter>
				<ProvidersPage embedded section="models" />
			</MemoryRouter>
		);

		expect(container.firstElementChild).toHaveClass('p-0', 'sm:p-0');
		expect(screen.queryByRole('heading', { name: 'Custom provider' })).not.toBeInTheDocument();
	});

	it('shows provider connections without object storage', async () => {
		render(
			<MemoryRouter>
				<ProvidersPage />
			</MemoryRouter>
		);

		expect(screen.queryByRole('heading', { name: 'Models' })).not.toBeInTheDocument();
		const modelsSection = screen.getByRole('heading', { name: 'OpenAI' }).closest('section');
		expect(modelsSection).not.toBeNull();
		expect(
			within(modelsSection!)
				.getAllByRole('heading')
				.map((heading) => heading.textContent)
		).toEqual(['OpenAI', 'Custom provider']);
		expect(screen.queryByRole('heading', { name: 'Local models' })).not.toBeInTheDocument();
		expect(screen.getByRole('heading', { name: 'Custom provider' })).toBeInTheDocument();
		expect(screen.queryByRole('heading', { name: 'Databases' })).not.toBeInTheDocument();
		expect(screen.getByRole('heading', { name: 'Search' })).toBeInTheDocument();
		expect(screen.queryByRole('heading', { name: /storage/i })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: /storage/i })).not.toBeInTheDocument();
		await waitFor(() => expect(window.provider.list).toHaveBeenCalled());
	});
});

it('saves Database credentials in the databases collection', async () => {
	const user = userEvent.setup();
	render(
		<MemoryRouter>
			<ProvidersPage section="databases" />
		</MemoryRouter>
	);
	expect(screen.queryByRole('button', { name: 'Connect', exact: true })).not.toBeInTheDocument();
	const input = await screen.findByLabelText('Pinecone API key');
	await user.type(input, '  database-secret  ');
	await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
	await waitFor(() =>
		expect(window.provider.set).toHaveBeenCalledWith({
			id: 'pinecone',
			apiKey: 'database-secret',
			kind: 'databases',
		})
	);
	expect(window.provider.list).toHaveBeenCalledWith('databases');
	expect(screen.getByText('Configured')).toBeInTheDocument();
	expect(screen.queryByText('database-secret')).not.toBeInTheDocument();
});

it('shows an empty state when no database plugin is enabled', () => {
	jest.mocked(databaseCatalog).mockReturnValue([]);
	render(
		<MemoryRouter>
			<ProvidersPage section="databases" />
		</MemoryRouter>
	);
	expect(screen.getByText('No database providers')).toBeInTheDocument();
	expect(
		screen.getByText('Enable a database in Plugins to configure it here.')
	).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Add provider' })).not.toBeInTheDocument();
});

it('loads and displays saved Database keys', async () => {
	jest.mocked(window.provider.list).mockResolvedValue([
		{
			id: 'pinecone',
			name: 'Pinecone',
			baseUrl: 'https://api.pinecone.io',
			saved: true,
		},
	]);
	render(
		<MemoryRouter>
			<ProvidersPage section="databases" />
		</MemoryRouter>
	);
	expect((await screen.findAllByText('Configured')).length).toBeGreaterThan(0);
	expect(screen.queryByText('database-secret')).not.toBeInTheDocument();
	const user = userEvent.setup();
	await user.click(screen.getByRole('button', { name: 'Options for Pinecone' }));
	await user.click(screen.getByRole('menuitem', { name: 'Edit API key' }));
	expect(screen.getByLabelText('Pinecone API key')).toHaveValue('');
	expect(screen.getByLabelText('Pinecone API key')).toHaveAttribute('placeholder', '************');
	expect(
		screen.getByLabelText('Pinecone API key').closest('[data-slot="item-actions"]')
	).not.toBeNull();
});

it.each([
	['models', 'OpenAI', 'openai'],
	['databases', 'Pinecone', 'pinecone'],
] as const)('resets a saved %s API key', async (section, name, id) => {
	jest.mocked(window.provider.list).mockResolvedValue([{ id, name, saved: true }]);
	const user = userEvent.setup();
	render(
		<MemoryRouter>
			<ProvidersPage section={section} />
		</MemoryRouter>
	);
	await screen.findByText('Configured');
	await user.click(screen.getByRole('button', { name: `Options for ${name}` }));
	await user.click(screen.getByRole('menuitem', { name: 'Reset' }));
	await waitFor(() => expect(window.provider.remove).toHaveBeenCalledWith(id, section));
	const item = screen.getByRole('heading', { name }).closest('[data-slot="item"]') as HTMLElement;
	expect(await within(item).findByLabelText(`${name} API key`)).toHaveValue('');
	expect(within(item).queryByText('Configured')).not.toBeInTheDocument();
	expect(within(item).getByRole('button', { name: 'settings.coding.getApiKey' })).toBeInTheDocument();
});

it('resets a saved custom provider connection', async () => {
	jest
		.mocked(window.provider.list)
		.mockResolvedValue([
			{
				id: 'custom',
				name: 'Custom provider',
				apiKey: 'saved-key',
				baseUrl: 'https://models.example/v1',
			},
		]);
	const user = userEvent.setup();
	render(
		<MemoryRouter>
			<ProvidersPage section="models" />
		</MemoryRouter>
	);
	await screen.findByText('Configured');
	await user.click(screen.getByRole('button', { name: 'Options for Custom provider' }));
	await user.click(screen.getByRole('menuitem', { name: 'Reset' }));
	await waitFor(() => expect(window.provider.remove).toHaveBeenCalledWith('custom', 'models'));
	expect(
		screen.getByRole('heading', { name: 'Custom provider' }).closest('[data-slot="item"]')
	).toHaveTextContent('Not configured');
});

it('masks saved model keys until editing', async () => {
	jest.mocked(window.provider.list).mockResolvedValue([
		{
			id: 'openai',
			name: 'OpenAI',
			saved: true,
		},
	]);
	render(
		<MemoryRouter>
			<ProvidersPage section="models" />
		</MemoryRouter>
	);

	expect((await screen.findAllByText('Configured')).length).toBeGreaterThan(0);
	expect(screen.queryByText('model-secret')).not.toBeInTheDocument();

	const user = userEvent.setup();
	await user.click(screen.getByRole('button', { name: 'Options for OpenAI' }));
	await user.click(screen.getByRole('menuitem', { name: 'Edit API key' }));
	expect(screen.getByLabelText('OpenAI API key')).toHaveValue('');
	expect(screen.getByLabelText('OpenAI API key')).toHaveAttribute('placeholder', '************');
	expect(
		screen.getByLabelText('OpenAI API key').closest('[data-slot="item-actions"]')
	).not.toBeNull();
});

it('keeps the key field and the API setup website available on model provider items', async () => {
	const user = userEvent.setup();
	render(
		<MemoryRouter>
			<ProvidersPage section="models" />
		</MemoryRouter>
	);

	const openaiItem = screen.getByRole('heading', { name: 'OpenAI' }).closest('[data-slot="item"]');
	expect(openaiItem).not.toBeNull();
	await user.click(within(openaiItem!).getByRole('button', { name: 'settings.coding.getApiKey' }));
	expect(window.app.openExternalUrl).toHaveBeenCalledWith('https://platform.openai.com/api-keys');
	expect(await within(openaiItem!).findByLabelText('OpenAI API key')).toBeInTheDocument();
	expect(within(openaiItem!).queryByRole('button', { name: 'Connect' })).not.toBeInTheDocument();
});

it('saves a custom OpenAI-compatible model provider', async () => {
	const user = userEvent.setup();
	render(
		<MemoryRouter>
			<ProvidersPage section="models" />
		</MemoryRouter>
	);

	const customProviderItem = screen
		.getByRole('heading', { name: 'Custom provider' })
		.closest('[data-slot="item"]');
	expect(customProviderItem).not.toBeNull();
	await user.click(within(customProviderItem!).getByRole('button', { name: 'Connect' }));
	const baseUrlInput = screen.getByLabelText('URL');
	const customItem = baseUrlInput.closest('[data-slot="item"]');
	expect(customItem).not.toBeNull();
	await user.type(baseUrlInput, 'https://models.example/v1');
	await user.type(screen.getByLabelText('API key'), 'custom-key');
	await user.click(within(customItem!).getByRole('button', { name: 'Save', exact: true }));

	await waitFor(() =>
		expect(window.provider.set).toHaveBeenCalledWith({
			id: 'custom',
			kind: 'models',
			apiKey: 'custom-key',
			baseUrl: 'https://models.example/v1',
		})
	);
	expect(screen.queryByLabelText('Model')).not.toBeInTheDocument();
});

it('masks saved Search keys until editing', async () => {
	jest.mocked(window.search.listProviders).mockResolvedValue([
		{
			id: 'brave',
			name: 'Brave',
			saved: true,
		},
	]);
	jest.mocked(window.search.getSettings).mockResolvedValue({
		engineId: 'brave',
		configured: { brave: true, tavily: false },
	});
	render(
		<MemoryRouter>
			<ProvidersPage section="search" />
		</MemoryRouter>
	);

	expect(await screen.findByText('Configured')).toBeInTheDocument();
	expect(screen.queryByText('search-secret')).not.toBeInTheDocument();

	const user = userEvent.setup();
	await user.click(screen.getByRole('button', { name: 'Options for Brave' }));
	await user.click(screen.getByRole('menuitem', { name: 'Edit API key' }));
	expect(screen.getByLabelText('Brave API key')).toHaveValue('');
	expect(screen.getByLabelText('Brave API key')).toHaveAttribute('placeholder', '************');
});

it('resets a saved Search API key', async () => {
	jest.mocked(window.search.getSettings).mockResolvedValue({
		engineId: 'brave',
		configured: { brave: true, tavily: false },
	});
	const user = userEvent.setup();
	render(
		<MemoryRouter>
			<ProvidersPage section="search" />
		</MemoryRouter>
	);
	await screen.findByText('Configured');
	await user.click(screen.getByRole('button', { name: 'Options for Brave' }));
	await user.click(screen.getByRole('menuitem', { name: 'Reset' }));
	await waitFor(() => expect(window.search.removeEngine).toHaveBeenCalledWith('brave'));
	expect(await screen.findByText('Not configured')).toBeInTheDocument();
	expect(screen.getByLabelText('Brave API key')).toHaveValue('');
});

it('edits Search provider credentials in the item row', async () => {
	const user = userEvent.setup();
	render(
		<MemoryRouter>
			<ProvidersPage section="search" />
		</MemoryRouter>
	);

	const input = await screen.findByLabelText('Brave API key');
	const item = input.closest('[data-slot="item"]');
	expect(item).not.toBeNull();
	expect(input.closest('[data-slot="item-actions"]')).not.toBeNull();
	await user.type(input, 'brave-secret');
	await user.click(within(item!).getByRole('button', { name: 'Save', exact: true }));
	await waitFor(() =>
		expect(window.search.saveEngine).toHaveBeenCalledWith('brave', { apiKey: 'brave-secret' })
	);
});

it('keeps the Database key editable when saving fails', async () => {
	jest.mocked(window.provider.set).mockRejectedValue(new Error('Could not store database key'));
	const user = userEvent.setup();
	render(
		<MemoryRouter>
			<ProvidersPage section="databases" />
		</MemoryRouter>
	);
	await user.type(await screen.findByLabelText('Pinecone API key'), 'database-secret');
	await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
	expect(await screen.findByRole('alert')).toHaveTextContent('Could not store database key');
	expect(screen.getByLabelText('Pinecone API key')).toHaveValue('database-secret');
});

it('places connected model providers before unconnected ones', async () => {
	jest.mocked(actionableProviderCatalog).mockReturnValue([
		{ id: 'openai', name: 'OpenAI', capabilities: '', supported: true },
		{ id: 'anthropic', name: 'Anthropic', capabilities: '', supported: true },
		{ id: 'deepseek', name: 'DeepSeek', capabilities: '', supported: true },
	]);
	jest
		.mocked(window.provider.list)
		.mockResolvedValue([{ id: 'anthropic', name: 'Anthropic', saved: true }]);
	render(
		<MemoryRouter>
			<ProvidersPage section="models" />
		</MemoryRouter>
	);
	await screen.findByText('Configured');
	expect(
		Array.from(document.querySelectorAll('[data-slot="item"] h2')).map(
			(heading) => heading.textContent
		)
	).toEqual(['Anthropic', 'OpenAI', 'DeepSeek']);
});

it.each([false])(
	'keeps the connected custom provider below hosted models when embedded is %s',
	async (embedded) => {
		jest.mocked(window.provider.list).mockResolvedValue([
			{
				id: 'custom',
				name: 'Custom provider',
				apiKey: 'saved-key',
				baseUrl: 'https://models.example/v1',
			},
		]);
		render(
			<MemoryRouter>
				<ProvidersPage embedded={embedded} section="models" />
			</MemoryRouter>
		);
		await screen.findByText('Configured');
		expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
			...(embedded ? [] : ['Models']),
			'OpenAI',
			'Custom provider',
		]);
	}
);

it('places connected search providers before unconnected ones', async () => {
	jest.mocked(actionableSearchCatalog).mockReturnValue([
		{ id: 'brave', name: 'Brave', capabilities: '', supported: true },
		{ id: 'tavily', name: 'Tavily', capabilities: '', supported: true },
	]);
	jest.mocked(window.search.getSettings).mockResolvedValue({
		engineId: 'tavily',
		configured: { brave: false, tavily: true },
	});
	render(
		<MemoryRouter>
			<ProvidersPage section="search" />
		</MemoryRouter>
	);
	await screen.findByText('Configured');
	expect(
		Array.from(document.querySelectorAll('[data-slot="item"] h2')).map(
			(heading) => heading.textContent
		)
	).toEqual(['Tavily', 'Brave']);
});

it('places connected database providers before unconnected ones', async () => {
	jest.mocked(databaseCatalog).mockReturnValue([
		{ id: 'pinecone', name: 'Pinecone', capabilities: '', supported: true },
		{ id: 'weaviate', name: 'Weaviate', capabilities: '', supported: true },
	]);
	jest
		.mocked(window.provider.list)
		.mockResolvedValue([{ id: 'weaviate', name: 'Weaviate', saved: true }]);
	render(
		<MemoryRouter>
			<ProvidersPage section="databases" />
		</MemoryRouter>
	);
	await screen.findByText('Configured');
	expect(
		Array.from(document.querySelectorAll('[data-slot="item"] h2')).map(
			(heading) => heading.textContent
		)
	).toEqual(['Weaviate', 'Pinecone']);
});
