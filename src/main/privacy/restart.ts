import { app } from 'electron';
import { quitHold } from '../quit/held';

export function restart(): void {
	quitHold.reopen = true;
	app.quit();
}
