import { isDeepStrictEqual } from 'node:util';

const kind = (value: unknown): string => (Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value);

export function typed<T extends object>(defaults: Partial<T> = {}) {
	let damaged: Record<string, unknown> = {};
	return {
		deserialize: (text: string): T => {
			damaged = {};
			const saved = JSON.parse(text);
			if (kind(saved) !== 'object') throw new SyntaxError('The settings are not a JSON object.');
			for (const [key, value] of Object.entries(defaults))
				if (value != null && key in saved && kind(saved[key]) !== kind(value)) {
					damaged[key] = saved[key];
					saved[key] = structuredClone(value);
				}
			return saved;
		},
		serialize: (settings: T): string => {
			const kept = Object.entries(damaged).filter(([key]) => isDeepStrictEqual(settings[key as keyof T], defaults[key as keyof T]));
			return JSON.stringify({ ...settings, ...Object.fromEntries(kept) }, undefined, '\t');
		},
	};
}
