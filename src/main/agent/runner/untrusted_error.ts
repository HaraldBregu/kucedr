import { UNTRUSTED_TAG } from './untrusted';

/** An error text a server may have written, short and marked as data. */
export function untrustedError(error: string): string {
	const text = error
		.replace(new RegExp(UNTRUSTED_TAG, 'gi'), (marker) => marker.replace('_', ' '))
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 300);
	return `<${UNTRUSTED_TAG}>${text}</${UNTRUSTED_TAG}>`;
}
