import { runToolCall } from '../../../../../src/main/agent/runner/run_tool_call';
import { jsonTool } from '../../../../../src/main/agent/tools/tool';
import type { RuntimeEvent } from '../../../../../src/main/agent/types';

it.each(['record_status', 'record_stop'])('uses %s without another approval for an existing operation', async (action) => {
	const run = jest.fn().mockResolvedValue('completed');
	const tool = jsonTool({ id: 'application', name: 'application', description: 'application', schema: {}, execute: run });
	const events: RuntimeEvent[] = [];
	for await (const event of runToolCall(tool, { id: 'status', name: 'application', args: { source: 'camera', action, id: 'recording' } }, undefined, undefined, { runId: 'run' })) events.push(event);
	expect(events.at(-1)).toMatchObject({ type: 'tool_call_end', permissionOutcome: 'allow', output: 'completed', isError: undefined });
	expect(run).toHaveBeenCalledTimes(1);
});
