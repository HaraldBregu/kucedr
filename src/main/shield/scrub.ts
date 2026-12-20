import { storedSecrets } from './secrets';

// The value with every stored key or token in its texts, as is or URL-encoded, turned into stars
// of the same length, so a terminal's layout stays where it was. Arrays and plain objects are
// walked; anything else, such as bytes or an Error, comes back as it is.
// ponytail: a key split across two chunks of a stream gets through; hold back each chunk's tail if that shows up.
export function scrub<T>(value: T): T {
	if (typeof value === 'string') {
		let text: string = value;
		for (const secret of storedSecrets())
			for (const form of [secret, encodeURIComponent(secret)])
				if (text.includes(form)) text = text.replaceAll(form, '*'.repeat(form.length));
		return text as T;
	}
	if (Array.isArray(value)) return value.map(scrub) as T;
	if (value && Object.getPrototypeOf(value) === Object.prototype)
		return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scrub(item)])) as T;
	return value;
}
