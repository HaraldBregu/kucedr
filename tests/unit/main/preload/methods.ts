import fs from 'node:fs';
import path from 'node:path';

type Method = (...args: unknown[]) => unknown;

const folder = path.join(process.cwd(), 'src/preload');
const methods = (value: unknown, at: string): [string, Method][] => {
	if (typeof value === 'function') return [[at, value as Method]];
	if (typeof value !== 'object' || value === null) return [];
	return Object.entries(value).flatMap(([key, item]) => methods(item, `${at}.${key}`));
};

export function preloadMethods(): [string, Method][] {
	return fs
		.readdirSync(folder)
		.filter((file) => !['index.ts', 'index.d.ts', 'normalize.ts'].includes(file))
		.flatMap((file) => Object.entries(jest.requireActual(path.join(folder, file)) as object))
		.flatMap(([name, api]) => methods(api, name));
}

export function channelKeys(definitions: object): Map<string, string> {
	const keys = new Map<string, string>();
	const walk = (value: unknown, key: string): void => {
		if (typeof value === 'string') keys.set(value, key);
		else for (const [name, item] of Object.entries(value as object)) walk(item, name);
	};
	walk({ ...definitions }, '');
	return keys;
}
