import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import McpPage from '../../../src/renderer/src/pages/settings/pages/mcp/Page';

const mcpApi = {
	list: jest.fn(),
	get: jest.fn(),
	save: jest.fn(),
	upsert: jest.fn(),
	delete: jest.fn(),
	registry: jest.fn(),
	importLocal: jest.fn(),
	configureLocal: jest.fn(),
	test: jest.fn(),
	oauthStatus: jest.fn(),
	oauthStart: jest.fn(),
};

function DetailTarget(): React.JSX.Element {
	const { mcpServerId } = useParams();
	return <p>Detail: {mcpServerId}</p>;
}

function renderPage(): ReturnType<typeof render> {
	return render(
		<MemoryRouter initialEntries={['/settings/mcp']}>
			<Routes>
				<Route path="/settings/mcp" element={<McpPage />} />
				<Route path="/settings/mcp/:mcpServerId" element={<DetailTarget />} />
			</Routes>
		</MemoryRouter>
	);
}

beforeEach(() => {
	jest.clearAllMocks();
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Object.defineProperty(window, 'mcp', { configurable: true, value: mcpApi });
	Object.defineProperty(window, 'app', {
		configurable: true,
		value: { mcps: jest.fn().mockResolvedValue([]) },
	});
	mcpApi.registry.mockResolvedValue({
		servers: [
			{
				id: 'remote',
				source: 'configured',
				data: { type: 'http', name: 'Remote docs', url: 'https://mcp.test', enabled: true },
			},
			{
				id: 'local',
				source: 'local',
				path: '/home/user/.kucedr/mcp/servers/local',
				data: {
					type: 'stdio',
					name: 'Local files',
					command: 'node',
					args: ['server.mjs'],
					cwd: '/local',
				},
			},
		],
		diagnostics: [],
	});
	mcpApi.upsert.mockResolvedValue({});
});

describe('MCP settings', () => {
	it('shows remote and local servers in one simple list', async () => {
		const { container } = renderPage();

		expect(await screen.findByText('Remote docs')).toBeInTheDocument();
		expect(screen.getByText('Local files')).toBeInTheDocument();
		expect(screen.getAllByRole('heading', { name: 'MCP servers' })).toHaveLength(1);
		expect(screen.queryByRole('heading', { name: 'Remote servers' })).not.toBeInTheDocument();
		expect(screen.queryByRole('heading', { name: 'Local servers' })).not.toBeInTheDocument();
		expect(container.querySelectorAll('[data-slot="card"]')).toHaveLength(2);
		expect(screen.queryByRole('button', { name: 'Open folder' })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument();
	});

	it('opens a server detail route from the list Item', async () => {
		const user = userEvent.setup();
		renderPage();

		await user.click(await screen.findByRole('link', { name: /Local files/ }));
		expect(await screen.findByText('Detail: local')).toBeInTheDocument();
	});

	it('enables and disables a server without opening its detail page', async () => {
		const user = userEvent.setup();
		renderPage();

		await user.click(await screen.findByRole('switch', { name: 'Disable Remote docs' }));

		await waitFor(() =>
			expect(mcpApi.upsert).toHaveBeenCalledWith('remote', {
				type: 'http',
				name: 'Remote docs',
				url: 'https://mcp.test',
				enabled: false,
			})
		);
		expect(screen.queryByText('Detail: remote')).not.toBeInTheDocument();
	});

	it('adds a service of a plugin only once it is switched on', async () => {
		const user = userEvent.setup();
		const provider = { id: 'notion', name: 'Notion', baseUrl: '' };
		jest.mocked(window.app.mcps).mockResolvedValue([
			{ id: 'notion', name: 'Notion', type: 'mcp', url: 'https://mcp.notion.test', provider },
			{ id: 'docs-again', name: 'Docs again', type: 'mcp', url: 'https://mcp.test', provider },
		] as never);
		mcpApi.test.mockRejectedValue(new Error('Sign in first.'));
		renderPage();

		const added = await screen.findByRole('switch', { name: 'Enable Notion' });
		expect(screen.queryByText('Docs again')).not.toBeInTheDocument();
		expect(mcpApi.upsert).not.toHaveBeenCalled();
		await user.click(added);
		await waitFor(() => expect(mcpApi.test).toHaveBeenCalledWith('notion'));
		expect(mcpApi.upsert.mock.calls).toEqual([['notion', { type: 'http', name: 'Notion', url: 'https://mcp.notion.test', enabled: true }]]);
	});

	it('asks for the organisation of a Microsoft service before it is added', async () => {
		const user = userEvent.setup();
		const id = '01234567-89ab-cdef-0123-456789abcdef';
		jest.mocked(window.app.mcps).mockResolvedValue([
			{ id: 'mail', name: 'Outlook', type: 'mcp', url: 'https://mcp.microsoft.test/{tenantId}/mail', provider: { id: 'ms', name: 'Microsoft', baseUrl: '' } },
		] as never);
		mcpApi.test.mockResolvedValue(undefined);
		renderPage();

		await user.click(await screen.findByRole('switch', { name: 'Enable Outlook' }));
		const dialog = within(await screen.findByRole('dialog'));
		const connect = dialog.getByRole('button', { name: 'settings.integrations.microsoft.add' });
		const [tenant, client] = dialog.getAllByRole('textbox');
		await user.type(tenant, 'evil.test/x?');
		await user.type(client, id);
		expect(connect).toBeDisabled();
		await user.clear(tenant);
		await user.type(tenant, id);
		await user.click(connect);
		await waitFor(() =>
			expect(mcpApi.upsert).toHaveBeenCalledWith('mail', { type: 'http', name: 'Outlook', url: `https://mcp.microsoft.test/${id}/mail`, client_id: id, enabled: true })
		);
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
	});

	it('keeps a server off and says why when it cannot be saved', async () => {
		const user = userEvent.setup();
		mcpApi.configureLocal.mockRejectedValue(new Error('The command is not allowed.'));
		mcpApi.registry.mockResolvedValue({
			servers: [{ id: 'local', source: 'local', path: '/local', data: { type: 'stdio', name: 'Local files', command: 'node', args: [], enabled: false } }],
			diagnostics: [],
		});
		renderPage();

		await user.click(await screen.findByRole('switch', { name: 'Enable Local files' }));
		expect(await screen.findByText('The command is not allowed.')).toBeInTheDocument();
		expect(screen.getByRole('switch', { name: 'Enable Local files' })).not.toBeChecked();
		expect(mcpApi.test).not.toHaveBeenCalled();
		expect(mcpApi.upsert).not.toHaveBeenCalled();
	});
});
