const getMcpServers = jest.fn();
const getMcpOauth = jest.fn();
const findMcpService = jest.fn();

jest.mock('../../../../../src/main/mcp', () => ({
	getMcpServers: () => getMcpServers(),
	getMcpOauth: (id: string) => getMcpOauth(id),
}));
jest.mock('../../../../../src/main/mcp/manifest', () => ({
	findMcpService: (url: string) => findMcpService(url),
}));

import { checkMcpAuthorization } from '../../../../../src/main/agent/runner/mcp_authorization_check';

beforeEach(() => {
	getMcpServers.mockReturnValue({
		docs: { type: 'http', url: 'https://mcp.example', name: 'Docs' },
	});
	getMcpOauth.mockReturnValue({});
	findMcpService.mockReturnValue(undefined);
});

it('requests authorization when tools are available but OAuth is missing', () => {
	expect(checkMcpAuthorization({ serverId: 'docs' })).toEqual({
		status: 'authorization_required',
		serverId: 'docs',
		serverName: 'Docs',
		message: expect.any(String),
	});
	expect(getMcpOauth).toHaveBeenCalledWith('docs');
});

it('does not request authorization when an OAuth token is stored', () => {
	getMcpOauth.mockReturnValue({ tokens: { access_token: 'token' } });
	expect(checkMcpAuthorization({ serverId: 'docs' })).toEqual({ status: 'already_authorized', serverId: 'docs' });
});

it('requests fresh authorization after a tool rejects a stored token', () => {
	getMcpOauth.mockReturnValue({ tokens: { access_token: 'stale-token' } });
	expect(checkMcpAuthorization({ serverId: 'docs', force: true })).toMatchObject({
		status: 'authorization_required',
		serverId: 'docs',
	});
});

it('does not offer OAuth for a server using a configured bearer token', () => {
	getMcpServers.mockReturnValue({
		docs: { type: 'http', url: 'https://mcp.example', name: 'Docs', token: 'configured-token' },
	});
	expect(checkMcpAuthorization({ serverId: 'docs' })).toEqual({ status: 'already_authorized', serverId: 'docs' });
});
