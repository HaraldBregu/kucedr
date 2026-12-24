import type { MaskSettings } from '../../shared/mask';
import { find } from './find';
import { getMask } from './settings';
import { swap, type Swap } from './swap';

// Hides sensitive values with typed placeholders that stay the same for as long as the session
// lives: a value gets [KIND_n] the first time it is found, and every later text has every value
// found so far replaced. values maps each placeholder back to its value.
export function session(settings: MaskSettings = getMask()): {
	read(text: string): void;
	hide(text: string): string;
	values: Map<string, string>;
} {
	const placeholders = new Map<string, string>();
	const values = new Map<string, string>();
	const counts = new Map<string, number>();
	const forms = new Map<string, Swap>();
	let swapped: ((text: string) => string) | undefined;
	const read = (text: string): void => {
		for (const [kind, value] of find(text, settings)) {
			if (placeholders.has(value)) continue;
			const placeholder = `[${kind}_${(counts.get(kind) ?? 0) + 1}]`;
			counts.set(kind, (counts.get(kind) ?? 0) + 1);
			placeholders.set(value, placeholder);
			values.set(placeholder, value);
			for (const form of [
				value,
				JSON.stringify(value).slice(1, -1),
				encodeURIComponent(value),
				encodeURIComponent(value).replaceAll('%20', '+'),
			])
				if (!forms.has(form)) forms.set(form, { kind, by: placeholder });
			swapped = undefined;
		}
	};
	return {
		values,
		read,
		hide(text) {
			read(text);
			swapped ??= swap(forms);
			return swapped(text);
		},
	};
}
