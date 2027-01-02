import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { ADDRESS_FIELDS, type BrowserAddress, type BrowserAddressValues } from '../../shared/browser_import';
import { currentWorkspace } from '../workspaces/current';
import { VaultError } from '../vault/error';
import { readSealed } from '../vault/read';
import { seal } from '../vault/seal';
import { writeFileAtomic } from './write';
import { BROWSER_FILES } from './stores';
import { phrase } from '../phrase';

// Names, emails, phone numbers and postal addresses the user saved for filling forms, per workspace.
const cache = new Map<string, BrowserAddress[]>();

function load(): { file: string; addresses: BrowserAddress[] } {
	const file = path.join(currentWorkspace().browser, BROWSER_FILES.addresses);
	let addresses = cache.get(file);
	if (!addresses) {
		try {
			addresses = JSON.parse(readSealed(file)) as BrowserAddress[];
		} catch (error) {
			if (error instanceof VaultError) throw error;
			addresses = [];
		}
		cache.set(file, addresses);
	}
	return { file, addresses };
}

function save(file: string, addresses: BrowserAddress[]): void {
	writeFileAtomic(file, seal(JSON.stringify(addresses)));
	cache.set(file, addresses);
}

export function listAddresses(): BrowserAddress[] {
	return load().addresses;
}

// Adds an entry, or replaces the one with this id. Empty fields are left out.
export function saveAddress(id: string | null, values: BrowserAddressValues): void {
	const entry: BrowserAddress = { id: id ?? randomUUID() };
	for (const field of ADDRESS_FIELDS) {
		const value = values[field]?.trim();
		if (value) Object.assign(entry, { [field]: value });
	}
	if (Object.keys(entry).length === 1) throw new Error(phrase('addressEmpty'));
	const { file, addresses } = load();
	if (id && !addresses.some((address) => address.id === id)) throw new Error(phrase('addressGone'));
	save(file, id ? addresses.map((address) => (address.id === id ? entry : address)) : [...addresses, entry]);
}

export function deleteAddress(id: string): void {
	const { file, addresses } = load();
	save(file, addresses.filter((address) => address.id !== id));
}
