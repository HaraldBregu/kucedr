import { hidden } from '../mask/hidden';
import { leaks } from './leaks';
import { refuse } from './refuse';

export function check(url: URL): void {
	refuse(url);
	let address = url.href;
	try {
		address = decodeURIComponent(address);
	} catch {
		// ponytail: an address that does not decode is checked as written.
	}
	if (leaks(url.href) || hidden(address).length > 0)
		throw new Error('The address carries a stored key or a value hidden from the model.');
}
