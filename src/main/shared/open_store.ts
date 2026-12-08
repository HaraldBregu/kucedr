import path from 'node:path';
import Store, { type Options } from 'electron-store';
import { aside } from '../browser/aside';

/** Opens a settings store; a file that is not valid JSON is set aside so the app still starts. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function openStore<T extends Record<string, any>>(options: Options<T>): Store<T> {
	try {
		return new Store<T>(options);
	} catch (error) {
		if (!(error instanceof SyntaxError) || !options.cwd) throw error;
		const file = path.join(options.cwd, `${options.name ?? 'config'}.json`);
		console.warn(`[settings] ${file} is not valid JSON; it was set aside and defaults are used.`);
		aside(file);
		return new Store<T>(options);
	}
}
