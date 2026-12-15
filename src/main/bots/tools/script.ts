import { z } from 'zod';
import { tool } from '../../agent/tools/tool';
import { listScripts } from '../../agent/tools/application/list';
import { script } from '../../agent/tools/application/script';

export const scriptTool = tool({
	id: 'script',
	category: 'system',
	name: 'Script',
	description:
		"Plugin scripts render a visual result (charts, drawings, views) straight into the user's view. action list returns the available scripts with their descriptions; action load returns the instructions of script name (every input field, allowed values and examples) and must come before run; action run runs script name with the input its instructions describe, built from real data, never invented. Its visual result is shown to the user automatically, so do not repeat it as text; on an error fix the input from the message and retry once.",
	inputSchema: z.object({
		action: z.enum(['list', 'load', 'run']),
		name: z.string().optional().describe('load, run: the script name from list.'),
		input: z.record(z.string(), z.unknown()).optional().describe('run: the input object documented in the instructions returned by load.'),
	}),
	policy: { kind: 'builtin', id: 'application' },
	execute: ({ action, name, input }) => {
		if (action === 'list') return listScripts();
		if (!name) throw new Error(`${action} needs name.`);
		return script(`script_${action}`, name, input);
	},
});
