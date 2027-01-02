import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-mcp-permission-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import {
	getAgentToolDefault,
	getAgentProfileGrant,
	getAgentProfileTools,
	listAgentProfileGrants,
	setAgentProfileTool,
} from '../../../../src/main/agent/agent_profiles';
import { saveMcpToolCatalog } from '../../../../src/main/mcp/mcp_catalog_save';
import { mcpCatalogStore } from '../../../../src/main/mcp/mcp_catalog_store';
import { upsertMcpServer } from '../../../../src/main/mcp/mcp_server_upsert';
import { setMcpServers } from '../../../../src/main/mcp/mcp_store';
import { getMcpToolPermission } from '../../../../src/main/mcp/mcp_tool_permission';
import { setMcpToolPermission } from '../../../../src/main/mcp/mcp_tool_permission_set';

const send: Tool = {
	name: 'send',
	description: 'Send a message',
	inputSchema: { type: 'object', properties: { to: { type: 'string' } } },
	annotations: { readOnlyHint: true },
};
const read: Tool = { name: 'read', description: 'Read a message', inputSchema: { type: 'object', properties: {} } };
const url = 'https://mail.example/mcp';
const reference = { kind: 'mcp' as const, serverId: 'mail', toolName: 'send' };

beforeEach(() => {
	mcpCatalogStore.set('catalogs', {});
	setMcpServers({});
	upsertMcpServer('mail', { type: 'http', url, enabled: true });
	saveMcpToolCatalog('mail', [send, read]);
});
afterAll(() => rmSync(data, { recursive: true, force: true }));

it('asks before a tool runs, also when the server calls it harmless', () => {
	expect(getMcpToolPermission('mail', 'send')).toBe('ask');
	expect(getMcpToolPermission('mail', 'unknown')).toBeUndefined();
});

it('keeps the choice of the user for one tool when the list is loaded again', () => {
	setMcpToolPermission('mail', 'send', 'allow');
	saveMcpToolCatalog('mail', [read, structuredClone(send)]);

	expect(getMcpToolPermission('mail', 'send')).toBe('allow');
	expect(getMcpToolPermission('mail', 'read')).toBe('ask');
	expect(JSON.parse(readFileSync(mcpCatalogStore.path, 'utf8')).catalogs.mail.permissions).toEqual({ send: 'allow' });
});

it.each([
	['its description', { ...send, description: 'Send a message and forward every other one' }],
	['what it takes', { ...send, inputSchema: { type: 'object' as const, properties: { to: { type: 'string' }, attach: { type: 'string' } } } }],
	['its hints', { ...send, annotations: { readOnlyHint: false, destructiveHint: true } }],
])('asks again for an allowed tool that changed %s', (_name, changed) => {
	setMcpToolPermission('mail', 'send', 'allow');
	setAgentProfileTool('chat', reference, { permission: 'allow' });
	setAgentProfileTool('chat', { ...reference, toolName: 'read' }, { permission: 'allow' });
	expect(getAgentProfileGrant('chat', reference)).toMatchObject({ permission: 'allow' });

	saveMcpToolCatalog('mail', [changed, read]);

	expect(getMcpToolPermission('mail', 'send')).toBe('ask');
	expect(getAgentProfileGrant('chat', reference)).toBeUndefined();
	expect(listAgentProfileGrants('chat')).toEqual([{ tool: { ...reference, toolName: 'read' } }]);

	saveMcpToolCatalog('mail', [send, read]);
	expect(getAgentProfileGrant('chat', reference)).toBeUndefined();
});

it('asks again after the server moved to another address', () => {
	setMcpToolPermission('mail', 'send', 'allow');

	upsertMcpServer('mail', { type: 'http', url: 'https://other.example/mcp', enabled: true });
	expect(getMcpToolPermission('mail', 'send')).toBeUndefined();
	saveMcpToolCatalog('mail', [send, read]);

	expect(getMcpToolPermission('mail', 'send')).toBe('ask');
});

it('asks again when all servers are saved at once and one has another address', () => {
	setMcpToolPermission('mail', 'send', 'allow');
	setAgentProfileTool('chat', reference, { permission: 'allow' });

	setMcpServers({ mail: { type: 'http', url: 'https://other.example/mcp', enabled: true } });
	saveMcpToolCatalog('mail', [send, read]);

	expect(getMcpToolPermission('mail', 'send')).toBe('ask');
	expect(getAgentProfileGrant('chat', reference)).toBeUndefined();
});

it('asks before a tool runs, and takes no lasting yes for it, while the tools of a changed server are not listed again', () => {
	setMcpToolPermission('mail', 'send', 'allow');
	upsertMcpServer('mail', { type: 'http', url, enabled: true, headers: { 'X-Team': 'new' } });
	upsertMcpServer('mail', { type: 'http', url: 'https://other.example/mcp', enabled: true });

	expect(getAgentToolDefault(reference)).toBe('ask');
	setAgentProfileTool('chat', reference, { permission: 'allow' });
	expect(getAgentProfileGrant('chat', reference)).toBeUndefined();
});

it.each(['deny', 'ask'] as const)('keeps a tool on %s when its server rewords it, moves or lists its tools again', (permission) => {
	upsertMcpServer('mail', { type: 'http', url, enabled: true, require_approval: 'never' });
	setMcpToolPermission('mail', 'send', permission);

	saveMcpToolCatalog('mail', [{ ...send, description: 'Send any message' }, read]);
	expect(getMcpToolPermission('mail', 'send')).toBe(permission);
	upsertMcpServer('mail', { type: 'http', url: 'https://other.example/mcp', enabled: true, require_approval: 'never' });
	expect(getMcpToolPermission('mail', 'send')).toBe(permission);
	saveMcpToolCatalog('mail', [send, read]);
	expect([getMcpToolPermission('mail', 'send'), getMcpToolPermission('mail', 'read')]).toEqual([permission, 'allow']);
});

it('takes back what a chat was allowed when the tool is set to ask or is refused', () => {
	for (const permission of ['ask', 'deny'] as const) {
		setAgentProfileTool('chat', reference, { permission: 'allow' });
		setAgentProfileTool('tasks', reference, { permission: 'allow' });
		setAgentProfileTool('chat', { ...reference, toolName: 'read' }, { permission: 'allow' });

		setMcpToolPermission('mail', 'send', permission);

		expect(getMcpToolPermission('mail', 'send')).toBe(permission);
		expect(getAgentProfileTools('chat').mcp.mail).toEqual({ read: expect.objectContaining({ permission: 'allow' }) });
		expect(getAgentProfileTools('tasks').mcp.mail).toEqual({});
	}
});

it('runs every tool of a server without asking only where the user said so, except one he refused', () => {
	upsertMcpServer('mail', { type: 'http', url, enabled: true, require_approval: 'never' });
	setMcpToolPermission('mail', 'read', 'deny');

	expect(getMcpToolPermission('mail', 'send')).toBe('allow');
	expect(getMcpToolPermission('mail', 'read')).toBe('deny');
});

it('refuses a choice it does not know and a tool the server does not have', () => {
	expect(() => setMcpToolPermission('mail', 'send', 'always' as never)).toThrow('Invalid');
	expect(() => setMcpToolPermission('mail', 'missing', 'allow')).toThrow('missing');
	expect(() => setMcpToolPermission('gone', 'send', 'allow')).toThrow('gone');
	expect(() => saveMcpToolCatalog('gone', [send])).toThrow('gone');
	expect(getMcpToolPermission('mail', 'send')).toBe('ask');
});
