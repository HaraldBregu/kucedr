import { powerSaveBlocker } from 'electron';

const blockers = new Map<string, number>();

// The computer does not go to sleep on its own while a bot works, or the assistant does in the hidden app; the display still may,
// and a closed lid still sleeps a Mac.
export function stayAwake(who: 'bots' | 'hidden', working: boolean): void {
	const blocker = blockers.get(who);
	if (working && blocker === undefined) blockers.set(who, powerSaveBlocker.start('prevent-app-suspension'));
	else if (!working && blocker !== undefined) {
		powerSaveBlocker.stop(blocker);
		blockers.delete(who);
	}
}
