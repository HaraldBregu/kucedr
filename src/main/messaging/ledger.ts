import path from 'node:path';
import { openStore } from '../shared/open_store';
import { userDataLocation } from '../shared/user_data_location';
import type { Ledger, MessagingState } from './types';

const EMPTY: MessagingState = {
	handle: null,
	privateKey: null,
	publicKey: null,
	cursor: 0,
	contacts: [],
	inbox: [],
	outbox: [],
};

export function fileLedger(): Ledger {
	const store = openStore<{ state: MessagingState }>({
		name: 'messaging',
		cwd: path.resolve(userDataLocation(), 'settings'),
		accessPropertiesByDotNotation: false,
		defaults: { state: EMPTY },
	});
	return {
		read: () => ({ ...EMPTY, ...structuredClone(store.get('state')) }),
		write: (state) => store.set('state', state),
	};
}
