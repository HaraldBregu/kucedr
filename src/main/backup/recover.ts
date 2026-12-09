import { CODE } from './hold';
import { restoreHold } from './restore_hold';
import { settleHold } from './settle';

/** Puts back the code folders of a restore that stopped before it could swap them back. */
export function recoverRestoredCode(): void {
	try {
		settleHold(Object.keys(CODE));
	} catch (error) {
		console.warn(
			`[backup] An unfinished restore could not be settled; ${restoreHold()} is kept for the next start:`,
			error
		);
	}
}
