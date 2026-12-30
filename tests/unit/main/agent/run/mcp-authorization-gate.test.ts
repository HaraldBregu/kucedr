const getMcpOauth = jest.fn();

jest.mock('../../../../../src/main/mcp', () => ({
	getMcpOauth: (id: string) => getMcpOauth(id),
	getMcpServers: () => ({ gmail: { type: 'http', url: 'https://mcp.example', name: 'Gmail' } }),
}));
jest.mock('../../../../../src/main/mcp/manifest', () => ({ findMcpService: () => undefined }));

import { runToolCall } from '../../../../../src/main/agent/runner/run_tool_call';
import { runToolCalls } from '../../../../../src/main/agent/runner/run_tool_calls';
import { jsonTool } from '../../../../../src/main/agent/tools/tool';
import { respondUserInput } from '../../../../../src/main/agent/user_input/user_input_pending';
import type { RuntimeEvent, ToolCall } from '../../../../../src/main/agent/types';

const nextRun = jest.fn(() => 'ran');
const nextTool = jsonTool({
	id: 'next_tool',
	name: 'Next',
	description: 'Next tool',
	schema: { type: 'object' },
	execute: nextRun,
});

beforeEach(() => {
	getMcpOauth.mockReset();
	getMcpOauth.mockReturnValue({});
	nextRun.mockClear();
});

it.each([
	['nobody is at a window', { runId: 'run' }],
	['a voice session or a task runs it', { runId: 'run', windowId: 7, toolProfile: 'voice' as const }],
])('signs in to no server when %s', async (_name, security) => {
	const call: ToolCall = { id: 'authorization', name: 'request_mcp_authorization', args: { serverId: 'gmail' } };
	const types = [];
	for await (const event of runToolCall(undefined, call, new AbortController().signal, undefined, security)) types.push(event.type);
	expect(types).toEqual(['tool_call_start', 'tool_call_end']);
	expect(call.result).toMatchObject({ isError: true, content: expect.stringContaining('only available in an interactive chat run') });
});

it.each([
	['cancel', false],
	['authorized', true],
])('holds the tool batch until %s and only proceeds when authorized', async (answer, proceed) => {
	const calls: ToolCall[] = [
		{ id: 'authorization', name: 'request_mcp_authorization', args: { serverId: 'gmail' } },
		{ id: 'next', name: 'next_tool', args: {} },
	];
	const events = runToolCalls(
		[nextTool],
		calls,
		new AbortController().signal,
		undefined,
		{ runId: 'run', windowId: 7 }
	);
	expect((await events.next()).value).toMatchObject({ type: 'tool_call_start' });
	const request = (await events.next()).value as Extract<
		RuntimeEvent,
		{ type: 'user_input_request' }
	>;
	expect(request).toMatchObject({ type: 'user_input_request', toolCallId: 'authorization' });
	expect(nextRun).not.toHaveBeenCalled();
	const resumed = events.next();
	await Promise.resolve();
	if (proceed) getMcpOauth.mockReturnValue({ tokens: { access_token: 'token' } });
	expect(
		respondUserInput(
			{
				requestId: request.requestId,
				runId: 'run',
				toolCallId: 'authorization',
				inputFingerprint: request.inputFingerprint,
			},
			[{ questionId: 'mcp-authorization', answer }],
			7
		)
	).toBe(true);
	await resumed;
	for await (const _event of events) void _event;
	expect(JSON.parse(calls[0].result?.content as string)).toMatchObject({
		status: proceed ? 'authorized' : 'cancelled',
	});
	expect(Boolean(calls[1].result)).toBe(proceed);
});
