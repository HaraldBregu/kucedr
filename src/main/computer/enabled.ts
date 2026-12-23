import { isLocked } from '../lock/state';
import { getComputerUse } from '../settings_store';

export function requireComputerUse(): void {
	if (!getComputerUse())
		throw new Error('Computer use is off. The user can turn it on in Settings → Computer use.');
	if (isLocked()) throw new Error('Kucedr is locked. The computer can be used again once the user unlocks it.');
}
