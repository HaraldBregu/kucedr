import { pluginScripts } from './plugin_script_list';
import { spawnPluginScript } from './plugin_script_spawn';

const MAX_RUNNING = 3;
const MAX_CACHED = 32;
const cache = new Map<string, Promise<string>>();
const waiting: (() => void)[] = [];
let running = 0;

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
	if (cached) {
		cache.delete(key);
		cache.set(key, cached);
		return cached;
	}

	const render = async (): Promise<string> => {
		if (running < MAX_RUNNING) running += 1;
		else await new Promise<void>((resolve) => waiting.push(resolve));
		try {
			return await spawnPluginScript(script, { input, theme });
		} finally {
			const next = waiting.shift();
			if (next) next();
			else running -= 1;
		}
	};
	const result = render();
	cache.set(key, result);
	const [oldest] = cache.keys();
	if (cache.size > MAX_CACHED) cache.delete(oldest);
	result.catch(() => {
		if (cache.get(key) === result) cache.delete(key);
	});
	return result;
}
