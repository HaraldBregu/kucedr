import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPluginScript } from '../../../plugins';
import { pluginScriptRef } from '../../../../shared/plugin_script_ref';
import { findScript } from './find';

export async function script(action: 'script_load' | 'script_run', name: string, input?: Record<string, unknown>) {
	const found = findScript(name);
	if (action === 'script_load') {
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
}
