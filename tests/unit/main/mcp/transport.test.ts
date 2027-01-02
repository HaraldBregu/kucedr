const mockHttpTransport = jest.fn();

jest.mock('@modelcontextprotocol/sdk/client/streamableHttp.js', () => ({
	StreamableHTTPClientTransport: mockHttpTransport,
}));
jest.mock('../../../../src/main/mcp/mcp_oauth_create_provider', () => ({
	createOAuthProvider: jest.fn(() => ({})),
}));
jest.mock('../../../../src/main/mcp/mcp_store', () => ({
	getMcpOauth: jest.fn(() => ({})),
	saveMcpOauth: jest.fn(),
}));
jest.mock('../../../../src/main/mcp/mcp_google_fetch', () => ({
	createGoogleMcpFetch: jest.fn(() => 'google-fetch'),
}));
jest.mock('../../../../src/main/plugins/plugins_settings', () => ({
	pluginSettings: () => ({ client_id: 'plugin-id', client_secret: 'plugin-secret' }),
}));
jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => jest.requireActual('./providers').mcpProviders,
}));

import { getMcpOauth } from '../../../../src/main/mcp/mcp_store';
import { createOAuthProvider } from '../../../../src/main/mcp/mcp_oauth_create_provider';
import { createGoogleMcpFetch } from '../../../../src/main/mcp/mcp_google_fetch';
import { buildTransport } from '../../../../src/main/mcp/mcp_client_build_transport';

const originalFetch = global.fetch;

beforeEach(() => {
	jest.clearAllMocks();
	mockHttpTransport.mockImplementation((_url, options) => ({ options }));
});

afterAll(() => {
	global.fetch = originalFetch;
});

it('rejects oversized streamed HTTP responses before the MCP SDK parses them', async () => {
	global.fetch = jest.fn().mockResolvedValue(new Response('x'.repeat(21_000_001)));
	buildTransport('remote', { type: 'http', url: 'https://mcp.example/rpc' });
	const boundedFetch = mockHttpTransport.mock.calls[0]?.[1]?.fetch as typeof fetch;

	const response = await boundedFetch('https://mcp.example/rpc');
	await expect(response.text().then(({ length }) => length)).rejects.toThrow('21 MB wire limit');
	expect((global.fetch as jest.Mock).mock.calls[0]?.[1]?.redirect).toBe('error');
});

it('takes a picture of several megabytes from a remote server', async () => {
	global.fetch = jest.fn().mockResolvedValue(new Response('x'.repeat(20_000_000), { headers: { 'content-length': '20000000' } }));
	buildTransport('remote', { type: 'http', url: 'https://mcp.example/rpc' });
	const boundedFetch = mockHttpTransport.mock.calls[0]?.[1]?.fetch as typeof fetch;

	expect((await (await boundedFetch('https://mcp.example/rpc')).text()).length).toBe(20_000_000);
});

it('rejects an oversized Content-Length without consuming the body', async () => {
	const cancel = jest.fn();
	global.fetch = jest.fn().mockResolvedValue({
		headers: new Headers({ 'content-length': '21000001' }),
		body: { cancel },
	});
	buildTransport('remote', { type: 'http', url: 'https://mcp.example/rpc' });
	const boundedFetch = mockHttpTransport.mock.calls[0]?.[1]?.fetch as typeof fetch;

	await expect(boundedFetch('https://mcp.example/rpc')).rejects.toThrow('21 MB wire limit');
	expect(cancel).toHaveBeenCalledTimes(1);
});

it('requires HTTPS except for loopback development servers', () => {
	expect(() =>
		buildTransport('remote', { type: 'http', url: 'http://mcp.example/rpc', token: 'secret' })
	).toThrow('Remote MCP servers must use HTTPS');
	expect(() =>
		buildTransport('local', { type: 'http', url: 'http://127.0.0.1:3000/rpc' })
	).not.toThrow();
});

it('requires explicit credentials for the GitHub remote MCP server', () => {
	expect(() =>
		buildTransport('github', { type: 'http', url: 'https://api.githubcopilot.com/mcp/' })
	).toThrow(
		'GitHub remote MCP requires a personal access token. GitHub does not support dynamic client registration.'
	);
	expect(() =>
		buildTransport('github', {
			type: 'http',
			url: 'https://api.githubcopilot.com/mcp/',
			token: 'github-token',
		})
	).not.toThrow();
});

it('creates local transports directly from the shared MCP configuration', () => {
	expect(() =>
		buildTransport('local', { type: 'stdio', command: process.execPath, args: ['server.mjs'] })
	).not.toThrow();
});

it.each(['gmailmcp.googleapis.com', 'calendarmcp.googleapis.com', 'drivemcp.googleapis.com', 'people.googleapis.com'])(
	'ignores persisted credentials and uses the plugin settings for %s',
	(host) => {
		jest
			.mocked(getMcpOauth)
			.mockReturnValue({ client_id: 'saved-id', client_secret: 'saved-secret' });
		buildTransport('saved-google', {
			type: 'http',
			url: `https://${host}/mcp/v1`,
			client_id: 'configured-id',
			client_secret: 'configured-secret',
		});
		expect(createOAuthProvider).toHaveBeenCalledWith(
			expect.objectContaining({ clientId: 'plugin-id', clientSecret: 'plugin-secret' })
		);
	}
);

it('uses the Google compatibility fetch only for Google MCP endpoints', () => {
	buildTransport('gmail', { type: 'http', url: 'https://gmailmcp.googleapis.com/mcp/v1' });
	expect(createGoogleMcpFetch).toHaveBeenCalledTimes(1);
	expect(mockHttpTransport.mock.calls[0]?.[1]?.fetch).toBe('google-fetch');
});

it('sends the token of a server and signs in with the client set for it, and sends neither when there is none', () => {
	jest.mocked(getMcpOauth).mockReturnValue({});
	buildTransport('remote', { type: 'http', url: 'https://mcp.example/rpc', token: 'own-token', client_id: 'own-id', client_secret: 'own-secret' });
	buildTransport('open', { type: 'http', url: 'https://mcp.example/rpc' });
	expect(mockHttpTransport.mock.calls.map(([, options]) => options.requestInit)).toEqual([{ headers: { Authorization: 'Bearer own-token' } }, undefined]);
	const [own, open] = jest.mocked(createOAuthProvider).mock.calls.map(([options]) => options);
	expect(own).toMatchObject({ clientId: 'own-id', clientSecret: 'own-secret' });
	expect(open).not.toHaveProperty('clientId');
	expect(open).not.toHaveProperty('clientSecret');
});

it('starts a local server on the path of the shell, with what is set for it and nothing else of the app', () => {
	process.env.KUCEDR_PRIVATE = 'secret';
	try {
		const transport = buildTransport('local', { type: 'stdio', command: 'node', args: ['server.mjs'], env: { REGION: 'eu' } }, '/shell/bin');
		const { args, env } = (transport as unknown as { _serverParams: { args: string[]; env: Record<string, string> } })._serverParams;
		expect(args).toEqual(['server.mjs']);
		expect(env).toMatchObject({ PATH: '/shell/bin', REGION: 'eu' });
		expect(env).not.toHaveProperty('KUCEDR_PRIVATE');
	} finally {
		delete process.env.KUCEDR_PRIVATE;
	}
});
