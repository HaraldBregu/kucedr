import { powerSaveBlocker } from 'electron';

let blocker: number | undefined;

// The computer does not go to sleep on its own while a bot works; the display still may, and a closed lid still sleeps a Mac.
export function stayAwake(working: boolean): void {
	if (working && blocker === undefined) blocker = powerSaveBlocker.start('prevent-app-suspension');
	else if (!working && blocker !== undefined) {
		powerSaveBlocker.stop(blocker);
		blocker = undefined;
	}
}
