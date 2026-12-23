import { getComputerUse } from '../settings_store';

export function requireComputerUse(): void {
	if (!getComputerUse())
		throw new Error('Computer use is off. The user can turn it on in Settings → Computer use.');
}
