import type { MaskSettings } from '../../shared/mask';
import { find } from './find';
import { getMask } from './settings';

// Hides sensitive values with typed placeholders that stay the same for as long as the session
// lives: a value gets [KIND_n] the first time it is found, and every later text has every value
// found so far replaced. values maps each placeholder back to its value.
export function session(settings: MaskSettings = getMask()): {
	hide(text: string): string;
	values: Map<string, string>;
} {
	const placeholders = new Map<string, string>();
	const values = new Map<string, string>();
	const counts = new Map<string, number>();
	let longest: Array<[string, string]> = [];
	return {
		values,
		hide(text) {
			let added = false;
			for (const [kind, value] of find(text, settings)) {
				if (placeholders.has(value)) continue;
				const placeholder = `[${kind}_${(counts.get(kind) ?? 0) + 1}]`;
				counts.set(kind, (counts.get(kind) ?? 0) + 1);
				placeholders.set(value, placeholder);
				values.set(placeholder, value);
				added = true;
			}
			if (added)
				longest = [...placeholders]
					.flatMap(([value, placeholder]) =>
						[
							...new Set([
								value,
								JSON.stringify(value).slice(1, -1),
								encodeURIComponent(value),
								encodeURIComponent(value).replaceAll('%20', '+'),
							]),
						].map(
							(form): [string, string] => [form, placeholder]
						)
					)
					.sort(([a], [b]) => b.length - a.length);
			return longest.reduce((result, [value, placeholder]) => result.split(value).join(placeholder), text);
		},
	};
}
