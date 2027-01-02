import path from 'node:path';
import Store, { type Options } from 'electron-store';
import { aside } from '../browser/aside';
import { typed } from './typed';

/** Opens a settings store; a file that is not a JSON object is set aside so the app still starts. A value of another type than its default reads as the default and stays in the file until another one is saved. */
export function openStore<T extends Record<string, any>>(given: Options<T>): Store<T> {
	const options = given.deserialize ? given : { ...given, ...typed<T>(given.defaults) };
	try {
		return new Store<T>(options);
	} catch (error) {
		if (!(error instanceof SyntaxError) || !options.cwd) throw error;
		const file = path.join(options.cwd, `${options.name ?? 'config'}.json`);
		console.warn(`[settings] ${file} is not a JSON object; it was set aside and defaults are used.`);
		aside(file);
		return new Store<T>(options);
	}
}
