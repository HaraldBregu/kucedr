import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { renderPluginScript } from '../../../plugins';
import { pluginScriptRef } from '../../../../shared/plugin_script_ref';
import { tool } from '../tool';
import { findScript } from './script';

export const scriptTool = tool({
	id: 'script',
	category: 'integration',
	name: 'Script',
	description:
		'Scripts from the Scripts section. action load returns the instructions of the script name: every input field, allowed values and examples; call it before run. action run runs the script name with the input documented in its instructions; its visual result is shown to the user automatically.',
	inputSchema: z.object({
		action: z.enum(['load', 'run']),
		name: z.string().describe('The script name from the Scripts section.'),
		input: z
			.record(z.string(), z.unknown())
			.optional()
			.describe('run: the input object documented in the instructions returned by load.'),
	}),
	execute: async ({ action, name, input }) => {
		const found = findScript(name);
		if (action === 'load') {
			const { instructions } = found.metadata;
			if (!instructions) throw new Error(`Plugin script "${name}" has no instructions.`);
			return readFileSync(path.join(found.directory, ...instructions.split('/')), 'utf8');
		}
		await renderPluginScript(name, input ?? {}, 'light');
		return {
			ok: true,
			shown: `${found.title} displayed to the user.`,
			script: pluginScriptRef(found.name, found.metadata.version, found.plugin),
		};
	},
});
