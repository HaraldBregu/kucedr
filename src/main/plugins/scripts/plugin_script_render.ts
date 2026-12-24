import { pluginScripts } from './plugin_script_list';
import { spawnPluginScript } from './plugin_script_spawn';

// ponytail: the last 30 renders; a chart rendered before that runs its script again.
const LIMIT = 30;
const cache = new Map<string, Promise<string>>();

/** Runs a plugin script with `{ input, theme }` on stdin and returns the HTML it prints. */
export function renderPluginScript(
	name: string,
	input: unknown,
	theme: 'light' | 'dark'
): Promise<string> {
	const script = pluginScripts().find((candidate) => candidate.name === name);
	if (!script) return Promise.reject(new Error(`No plugin script named "${name}".`));
	const key = JSON.stringify([
		script.directory,
		script.plugin.version,
		script.metadata.version,
		name,
		input,
		theme,
	]);
	const cached = cache.get(key);
	if (cached) return cached;

	const result = spawnPluginScript(script, { input, theme });
	cache.set(key, result);
	if (cache.size > LIMIT) cache.delete(cache.keys().next().value as string);
	result.catch(() => cache.delete(key));
	return result;
}
