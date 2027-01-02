import { UNTRUSTED_TAG } from './untrusted';

/** An error or note a server may have written, short and marked as data. */
export function untrustedError(error: string, limit = 300): string {
	const text = error
		.replace(new RegExp(UNTRUSTED_TAG, 'gi'), (marker) => marker.replace('_', ' '))
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, limit);
	return `<${UNTRUSTED_TAG}>${text}</${UNTRUSTED_TAG}>`;
}
