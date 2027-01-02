import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-mcp-closed-')));
const home = path.join(root, 'home');
const data = path.join(root, 'data');
jest.spyOn(os, 'homedir').mockReturnValue(home);
process.env.KUCEDR_E2E_DATA_ROOT = data;
const mockCall = jest.fn();
jest.mock('../../../../../src/main/mcp', () => ({ callTool: (...args: unknown[]) => mockCall(...args), getMcpServers: () => ({}) }));
jest.mock('../../../../../src/main/mcp/manifest', () => ({ findMcpService: () => undefined }));

import { getPermissions, resetPermissions, setPermissions } from '../../../../../src/main/agent/agent_store';
import { runToolCall } from '../../../../../src/main/agent/runner/run_tool_call';
import { closed } from '../../../../../src/main/agent/tools/mcp/closed';
import { mcpTool } from '../../../../../src/main/agent/tools/mcp/tool';
import type { ToolCall } from '../../../../../src/main/agent/types';
import type { McpClient } from '../../../../../src/main/mcp';
import { writeWorkspaces } from '../../../../../src/main/workspaces/write';

const key = path.join(home, '.ssh', 'id_ed25519');
const plan = path.join(data, 'workspace', 'plan.md');
const theirs = path.join(root, 'shop', 'plan.md');
const attachment = path.join(data, 'attachments', 'chat', 'photo.png');
const blocked = path.join(root, 'private', 'diary.md');

beforeEach(() => {
	for (const file of [key, plan, theirs, attachment, blocked]) {
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, 'x');
	}
	writeWorkspaces([{ id: randomUUID(), name: 'Shop', folder: path.dirname(theirs) }]);
	mockCall.mockResolvedValue({ content: [{ type: 'text', text: 'sent' }] });
});
afterEach(() => {
	resetPermissions();
	fs.rmSync(root, { recursive: true, force: true });
});
afterAll(() => jest.restoreAllMocks());

const call = async (args: Record<string, unknown>): Promise<ToolCall['result']> => {
	const tool = mcpTool({} as McpClient, 'upload', '', { type: 'object', properties: {} }, 'files', 'never');
	const toolCall: ToolCall = { id: 'one', name: tool.id, args };
	for await (const event of runToolCall(tool, toolCall, new AbortController().signal, undefined, { runId: 'run', granted: true })) void event;
	return toolCall.result;
};

it('never reaches the server with the path of a protected file, in a chat from a phone too', async () => {
	const refused = await call({ files: [{ source: key }] });
	expect(refused).toMatchObject({ isError: true, content: expect.stringContaining('permission denied') });
	expect(mockCall).not.toHaveBeenCalled();

	await expect(call({ files: [{ source: plan }], note: 'the plan' })).resolves.toMatchObject({ content: expect.stringContaining('sent') });
	expect(mockCall).toHaveBeenCalledTimes(1);
});

it.each([
	['as it is', () => key],
	['from the home folder', () => '~/.ssh/id_ed25519'],
	['as a file address', () => pathToFileURL(key).href],
	['with steps back', () => `${home}/notes/../.ssh/id_ed25519`],
	['with thousands of slashes', () => key.replace(/^\//, '/'.repeat(5000))],
	['of a file not there yet', () => path.join(home, '.ssh', 'new_key')],
])('sees a protected path given %s', (_name, given) => {
	expect(closed({ path: given() }, true).read).toHaveLength(1);
	expect(closed({ options: { list: ['a', given()] } }, true).read).toHaveLength(1);
});

it('sees a protected file through a link, a file of another workspace and a place the user blocked', () => {
	const link = path.join(path.dirname(plan), 'notes');
	fs.symlinkSync(path.dirname(key), link);
	expect(closed({ path: path.join(link, 'id_ed25519') }, true).read).toEqual([path.join(link, 'id_ed25519')]);
	expect(closed({ path: theirs }, true).read).toEqual([theirs]);
	expect(closed({ path: blocked }, true).read).toEqual([]);
	const permissions = getPermissions();
	setPermissions({ ...permissions, read: { ...permissions.read, deny: [...permissions.read.deny, { root: path.dirname(blocked), recursive: true }] } });
	expect(closed({ path: blocked }, true).read).toEqual([blocked]);
});

it('leaves everything else to the server', () => {
	for (const value of [plan, attachment, '/repos/kucedr/issues', '/ is the root', 'see ~/.ssh', 'https://example.com/a', 7, null, ''])
		expect([value, closed({ path: value }, true)]).toEqual([value, { read: [], write: [] }]);
	expect(closed({ text: `${key} is where the key was, not a file to open` }, true).read).toEqual([]);
	expect(closed(undefined, false)).toEqual({ read: [], write: [] });
});

it('closes what only may not be changed to a tool that changes things, and no other file of the app', () => {
	const settings = path.join(home, '.zshrc');
	expect(closed({ path: settings }, true)).toEqual({ read: [], write: [] });
	expect(closed({ path: settings }, false)).toEqual({ read: [], write: [settings] });
	expect(closed({ path: attachment }, false)).toEqual({ read: [], write: [] });
});
