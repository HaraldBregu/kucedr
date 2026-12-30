const getMcpServersState = jest.fn();
const setMcpServersState = jest.fn();

jest.mock('../../../../src/main/mcp/mcp_store_state', () => ({
	getMcpServersState,
	setMcpServersState,
}));

import { upsertMcpServer } from '../../../../src/main/mcp/mcp_server_upsert';
import { setMcpServers } from '../../../../src/main/mcp/mcp_store';

beforeEach(() => {
	jest.clearAllMocks();
	getMcpServersState.mockReturnValue([
		{
			id: 'remote',
			type: 'http',
			url: 'https://old.example/mcp',
			client_id: 'client',
			tokens: { access_token: 'secret', token_type: 'bearer' },
			codeVerifier: 'verifier',
		},
	]);
});

describe('MCP server upsert', () => {
	it('preserves OAuth state for non-identity changes', () => {
		upsertMcpServer('remote', {
			type: 'http',
			url: 'https://old.example/mcp',
			client_id: 'client',
			enabled: false,
		});

		expect(setMcpServersState).toHaveBeenCalledWith([
			expect.objectContaining({
				tokens: expect.any(Object),
				codeVerifier: 'verifier',
				enabled: false,
			}),
		]);
	});

	it('clears OAuth state when the endpoint changes', () => {
		upsertMcpServer('remote', {
			type: 'http',
			url: 'https://new.example/mcp',
			client_id: 'client',
		});

		expect(setMcpServersState).toHaveBeenCalledWith([
			{ id: 'remote', type: 'http', url: 'https://new.example/mcp', client_id: 'client' },
		]);
	});

	it('clears credentials during bulk save when the endpoint changes', () => {
		setMcpServers({
			remote: { type: 'http', url: 'https://new.example/mcp', client_id: 'client' },
		});

		expect(setMcpServersState).toHaveBeenCalledWith([
			{ id: 'remote', type: 'http', url: 'https://new.example/mcp', client_id: 'client' },
		]);
	});

	it('preserves credentials during bulk save when the endpoint is unchanged', () => {
		setMcpServers({
			remote: { type: 'http', url: 'https://old.example/mcp', client_id: 'client', enabled: false },
		});

		expect(setMcpServersState).toHaveBeenCalledWith([
			expect.objectContaining({
				tokens: expect.any(Object),
				codeVerifier: 'verifier',
				enabled: false,
			}),
		]);
	});

	it('clears environment secrets when a stdio command changes', () => {
		getMcpServersState.mockReturnValue([
			{
				id: 'local',
				type: 'stdio',
				command: 'trusted-command',
				args: ['serve'],
				cwd: '/trusted',
				env: { SECRET: 'value' },
			},
		]);

		setMcpServers({
			local: { type: 'stdio', command: 'other-command', args: ['serve'], cwd: '/trusted' },
		});

		expect(setMcpServersState).toHaveBeenCalledWith([
			{
				id: 'local',
				type: 'stdio',
				command: 'other-command',
				args: ['serve'],
				cwd: '/trusted',
			},
		]);
	});
});

it('keeps a redacted client secret when the settings form submits an undefined value', () => {
	getMcpServersState.mockReturnValue([
		{
			id: 'remote',
			type: 'http',
			url: 'https://old.example/mcp',
			client_id: 'client',
			client_secret: 'saved-secret',
		},
	]);
	upsertMcpServer('remote', {
		type: 'http',
		url: 'https://old.example/mcp',
		client_id: 'client',
		client_secret: undefined,
	});
	expect(setMcpServersState).toHaveBeenCalledWith([
		expect.objectContaining({ client_secret: 'saved-secret' }),
	]);
	upsertMcpServer('remote', {
		type: 'http',
		url: 'https://old.example/mcp',
		client_id: 'different-client',
		client_secret: undefined,
	});
	expect(setMcpServersState.mock.calls[1][0][0].client_secret).toBeUndefined();
});

describe('a server the user signed in to', () => {
	const signedIn = {
		id: 'remote',
		type: 'http',
		url: 'https://old.example/mcp',
		client_id: 'registered',
		redirect_uris: ['http://127.0.0.1/callback'],
		tokens: { access_token: 'secret', token_type: 'bearer' },
	};
	const saved = (): Record<string, unknown> => setMcpServersState.mock.lastCall[0][0];

	it('stays signed in when a page opened before that saves another setting', () => {
		getMcpServersState.mockReturnValue([signedIn]);
		upsertMcpServer('remote', { type: 'http', url: 'https://old.example/mcp', enabled: false });
		expect(saved()).toMatchObject({ client_id: 'registered', tokens: signedIn.tokens, enabled: false });
	});

	it('stays signed in with the client of its plugin, which the page does not show', () => {
		const { redirect_uris: _uris, ...google } = signedIn;
		getMcpServersState.mockReturnValue([{ ...google, tokensClientId: 'registered' }]);
		upsertMcpServer('remote', { type: 'http', url: 'https://old.example/mcp', name: 'Mail' });
		expect(saved()).toMatchObject({ client_id: 'registered', tokens: signedIn.tokens, name: 'Mail' });
	});

	it('is signed out when its client ID is emptied, and registers again at another address', () => {
		getMcpServersState.mockReturnValue([signedIn]);
		upsertMcpServer('remote', { type: 'http', url: 'https://old.example/mcp', client_id: '' });
		expect(saved().tokens).toBeUndefined();
		expect(saved().client_id).toBeUndefined();
		upsertMcpServer('remote', { type: 'http', url: 'https://new.example/mcp', client_id: 'registered' });
		expect(saved().tokens).toBeUndefined();
		expect(saved().client_id).toBeUndefined();
	});
});
