import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { McpData, McpServerInfo, McpTestResult } from '../../../src/shared/mcp_types';
import McpDetailsPage from '../../../src/renderer/src/pages/settings/pages/mcp/details/Page';

jest.mock('../../../src/renderer/src/lib/providers', () => ({
	mcps: () => [
		...['gmailmcp.googleapis.com', 'calendarmcp.googleapis.com', 'drivemcp.googleapis.com', 'people.googleapis.com'].map((host) => ({
			url: `https://${host}/mcp/v1`,
			oauth: { client_id_setting: 'client_id' },
		})),
		{ url: 'https://api.githubcopilot.com/mcp/', oauth: { credentials_required: true } },
	],
}));

const mcpApi = {
	list: jest.fn(),
	get: jest.fn(),
	save: jest.fn(),
	upsert: jest.fn(),
	registry: jest.fn(),
	catalog: jest.fn(),
	setToolPermission: jest.fn(),
	importLocal: jest.fn(),
	configureLocal: jest.fn(),
	getRoot: jest.fn(),
	openRoot: jest.fn(),
	test: jest.fn(),
	oauthStatus: jest.fn(),
	oauthStart: jest.fn(),
};

let server: McpServerInfo;

function renderDetails(id: string): ReturnType<typeof render> {
	return render(
		<MemoryRouter initialEntries={[`/settings/mcp/${encodeURIComponent(id)}`]}>
			<Routes>
				<Route path="/settings/mcp" element={<p>MCP list</p>} />
				<Route path="/settings/mcp/:mcpServerId" element={<McpDetailsPage />} />
			</Routes>
		</MemoryRouter>
	);
}

beforeEach(() => {
	jest.clearAllMocks();
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Object.defineProperty(window, 'mcp', { configurable: true, value: mcpApi });
	Object.defineProperty(window, 'app', { configurable: true, value: { mcps: jest.fn().mockResolvedValue([]) } });
	mcpApi.catalog.mockResolvedValue(null);
	mcpApi.registry.mockImplementation(async () => ({ servers: [server], diagnostics: [] }));
	mcpApi.configureLocal.mockImplementation(async (_id: string, data: McpData) => {
		server = { ...server, data };
		return server;
	});
	mcpApi.upsert.mockImplementation(async (_id: string, data: McpData) => {
		server = { ...server, data };
		return {};
	});
	mcpApi.test.mockResolvedValue({
		ok: true,
		tools: ['search', 'read'],
		toolDetails: [
			{ name: 'search', description: 'Search indexed documents.', inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
			{ name: 'read', description: 'Read a document.' },
		],
		toolCount: 2,
		durationMs: 25,
	});
	mcpApi.oauthStatus.mockResolvedValue(false);
});

describe('MCP details', () => {
	it('uses the router-decoded server ID without decoding it twice', async () => {
		server = {
			id: 'remote%docs',
			source: 'configured',
			data: { type: 'http', name: 'Percent ID server', url: 'https://mcp.test' },
		};

		renderDetails('remote%docs');

		expect(await screen.findByRole('heading', { name: 'Percent ID server' })).toBeInTheDocument();
		expect(mcpApi.registry).toHaveBeenCalledTimes(1);
	});

	it('edits and saves a discovered package through its local manifest API', async () => {
		const user = userEvent.setup();
		server = {
			id: 'local',
			source: 'local',
			path: '/home/user/.kucedr/mcp/servers/local',
			data: {
				type: 'stdio',
				name: 'Local files',
				command: 'node',
				args: ['server.mjs'],
				env: { MODE: 'dev' },
				cwd: '/local',
				require_approval: 'always',
			},
		};
		renderDetails('local');

		expect(await screen.findByRole('heading', { name: 'Local files' })).toBeInTheDocument();
		expect(screen.getByLabelText('Command')).toHaveValue('node');
		expect(screen.getByLabelText('Working directory (optional)')).toHaveValue('/local');
		const envKey = screen.getByLabelText('Environment variables (optional)');
		const envValue = screen.getByLabelText('Value', { selector: '#mcp-env-value' });
		await user.type(envKey, 'DEMO_COMPANY');
		await user.type(envValue, 'Kucedr Studio');
		await user.click(screen.getByRole('button', { name: 'Add environment variable' }));
		await waitFor(() =>
			expect(mcpApi.configureLocal).toHaveBeenCalledWith(
				'local',
				expect.objectContaining({
					type: 'stdio',
					env: { MODE: 'dev', DEMO_COMPANY: 'Kucedr Studio' },
					cwd: '/local',
					require_approval: 'always',
				})
			)
		);
		expect(await screen.findByText('MCP server saved.')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Remove MCP server' })).not.toBeInTheDocument();
	});

	it('tests and saves a configured remote server, with no way to remove it', async () => {
		const user = userEvent.setup();
		server = {
			id: 'remote',
			source: 'configured',
			data: { type: 'http', name: 'Remote docs', url: 'https://old.test', enabled: true },
		};
		renderDetails('remote');
		await screen.findByRole('heading', { name: 'Remote docs' });

		expect(screen.queryByRole('button', { name: 'All servers' })).not.toBeInTheDocument();
		const testButton = screen.getByRole('button', { name: 'Test' });
		expect(screen.getByLabelText('Server URL')).toHaveClass('h-8');
		await user.click(testButton);
		expect(await screen.findByText('2 tools · 25 ms')).toBeInTheDocument();
		expect(screen.getByText('search')).toBeInTheDocument();
		expect(screen.getByText(/Search indexed documents/)).toBeInTheDocument();
		await user.click(screen.getByText('Input schema'));
		expect(screen.getByText(/"query":/)).toBeVisible();

		const url = screen.getByLabelText('Server URL');
		await user.clear(url);
		await user.type(url, 'https://new.test');
		await user.tab();
		await waitFor(() =>
			expect(mcpApi.upsert).toHaveBeenCalledWith(
				'remote',
				expect.objectContaining({ type: 'http', url: 'https://new.test' })
			)
		);

		expect(screen.queryByRole('button', { name: 'Remove MCP server' })).not.toBeInTheDocument();
	});

	it('keeps the test result visible while retesting and after the dismissal interval', async () => {
		server = {
			id: 'remote',
			source: 'configured',
			data: { type: 'http', name: 'Remote docs', url: 'https://mcp.test' },
		};
		renderDetails('remote');
		fireEvent.click(await screen.findByRole('button', { name: 'Test' }));
		expect(await screen.findByText('2 tools · 25 ms')).toBeInTheDocument();

		jest.useFakeTimers();
		try {
			act(() => jest.advanceTimersByTime(5_100));
			expect(screen.getByText('2 tools · 25 ms')).toBeInTheDocument();
		} finally {
			jest.useRealTimers();
		}

		let resolveTest!: (result: McpTestResult) => void;
		mcpApi.test.mockImplementationOnce(
			() => new Promise<McpTestResult>((resolve) => (resolveTest = resolve))
		);
		fireEvent.click(screen.getByRole('button', { name: 'Test' }));
		expect(screen.getByText('2 tools · 25 ms')).toBeInTheDocument();
		await act(async () => {
			resolveTest({ ok: false, tools: [], toolCount: 0, durationMs: 30, error: 'Offline' });
		});
		expect(screen.getByText('Offline')).toBeInTheDocument();
	});

	it('uses PAT authentication instead of unsupported OAuth registration for GitHub', async () => {
		const user = userEvent.setup();
		server = {
			id: 'github',
			source: 'configured',
			data: {
				type: 'http',
				name: 'GitHub',
				url: 'https://api.githubcopilot.com/mcp/',
				enabled: true,
			},
		};
		renderDetails('github');

		const token = await screen.findByLabelText('GitHub personal access token');
		expect(screen.queryByRole('button', { name: 'Connect with OAuth' })).not.toBeInTheDocument();
		await user.type(token, 'github-token');
		await waitFor(() =>
			expect(mcpApi.upsert).toHaveBeenCalledWith(
				'github',
				expect.objectContaining({ token: 'github-token' })
			)
		);
	});
});

it.each(['gmailmcp.googleapis.com', 'calendarmcp.googleapis.com', 'drivemcp.googleapis.com', 'people.googleapis.com'])(
	'shows only OAuth controls for %s and clears stored credentials',
	async (host) => {
		const user = userEvent.setup();
		server = {
			id: 'google',
			source: 'configured',
			data: {
				type: 'http',
				url: `https://${host}/mcp/v1`,
				token: 'old-token',
				client_id: 'old-client',
				client_secret: 'old-secret',
			},
		};
		mcpApi.oauthStart.mockResolvedValue({ status: 'authorized' });
		renderDetails('google');
		const connect = await screen.findByRole('button', { name: 'Connect with OAuth' });
		expect(screen.queryByLabelText(/Access token/i)).not.toBeInTheDocument();
		expect(screen.queryByLabelText(/Client ID/i)).not.toBeInTheDocument();
		expect(screen.queryByLabelText(/Client secret/i)).not.toBeInTheDocument();
		expect(screen.queryByText(/GOOGLE_CLIENT_ID|GOOGLE_CLIENT_SECRET/)).not.toBeInTheDocument();
		expect(screen.queryByText('Advanced')).not.toBeInTheDocument();
		await user.click(connect);
		await screen.findByText('Authenticated');
		expect(mcpApi.upsert).toHaveBeenCalledTimes(1);
		expect(mcpApi.upsert).toHaveBeenCalledWith(
			'google',
			expect.objectContaining({
				type: 'http',
				url: `https://${host}/mcp/v1`,
				token: undefined,
				client_id: undefined,
				client_secret: undefined,
			})
		);
		expect(mcpApi.oauthStart).toHaveBeenCalledWith('google');
	}
);

it('shows saved OAuth credentials as authenticated without exposing them', async () => {
	server = {
		id: 'google',
		source: 'configured',
		data: { type: 'http', name: 'Gmail', url: 'https://gmailmcp.googleapis.com/mcp/v1' },
	};
	mcpApi.oauthStatus.mockResolvedValue(true);
	renderDetails('google');

	expect(await screen.findByText('Authenticated')).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Connect with OAuth' })).not.toBeInTheDocument();
});

it('keeps the sign-in made on the page with the next change, and lists the tools it gave', async () => {
	server = { id: 'docs', source: 'configured', data: { type: 'http', name: 'Docs', url: 'https://docs.example/mcp' } };
	mcpApi.oauthStart.mockImplementation(async () => {
		server = { ...server, data: { ...server.data, client_id: 'registered' } as McpData };
		mcpApi.oauthStatus.mockResolvedValue(true);
		mcpApi.catalog.mockResolvedValue({ tools: ['search'], toolDetails: [{ name: 'search', description: 'Search documents.' }] });
	});
	renderDetails('docs');
	await userEvent.click(await screen.findByRole('button', { name: 'Connect with OAuth' }));
	expect(await screen.findByText('Authenticated')).toBeInTheDocument();
	expect(await screen.findByText('Search documents.')).toBeInTheDocument();
	mcpApi.upsert.mockClear();
	fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Papers' } });
	await waitFor(() => expect(mcpApi.upsert).toHaveBeenCalledWith('docs', expect.objectContaining({ name: 'Papers', client_id: 'registered' })));
	expect(screen.getByText('Authenticated')).toBeInTheDocument();
});

it('asks for a new sign-in once a changed address dropped the saved one', async () => {
	server = { id: 'docs', source: 'configured', data: { type: 'http', name: 'Docs', url: 'https://docs.example/mcp' } };
	mcpApi.oauthStatus.mockResolvedValue(true);
	mcpApi.upsert.mockImplementation(async (_id: string, data: McpData) => {
		server = { ...server, data };
		mcpApi.oauthStatus.mockResolvedValue(false);
		return {};
	});
	renderDetails('docs');
	expect(await screen.findByText('Authenticated')).toBeInTheDocument();
	const address = screen.getByLabelText('Server URL');
	fireEvent.change(address, { target: { value: 'https://new.example/mcp' } });
	expect(screen.getByText('Authenticated')).toBeInTheDocument();
	fireEvent.blur(address);
	expect(await screen.findByRole('button', { name: 'Connect with OAuth' })).toBeEnabled();
	expect(screen.queryByText('Authenticated')).not.toBeInTheDocument();
});
