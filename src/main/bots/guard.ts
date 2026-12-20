import { app, dialog } from 'electron';
import type { AppState } from '../app_state';
import { loadTranslations } from '../i18n';
import { quitHold } from '../quit/held';
import { getLanguage } from '../settings_store';
import { runHidden } from './hidden';
import { botLoops } from './loops';

// A quit while bots work asks first: keep them running hidden until they finish, quit anyway, or cancel. It runs ahead of the
// other quit handlers and holds the quit meanwhile, so they wait for the quit that goes ahead.
export function guardQuit(appState: AppState): void {
	let decided = false;
	let asking = false;
	const quit = (): void => {
		decided = true;
		app.quit();
	};
	app.prependListener('before-quit', (event) => {
		const count = [...botLoops.values()].reduce((sum, loops) => sum + loops.length, 0);
		quitHold.held = !decided && count > 0;
		if (!quitHold.held) return;
		event.preventDefault();
		appState.setQuitting(false);
		if (asking) return;
		asking = true;
		const lines = (loadTranslations(getLanguage(), 'main') as unknown as { notifications: { quit: Record<string, string> } })
			.notifications.quit;
		void dialog
			.showMessageBox({
				type: 'question',
				message: lines.message.replace('{{count}}', String(count)),
				detail: lines.detail,
				buttons: [lines.background, lines.quit, lines.cancel],
				defaultId: 0,
				cancelId: 2,
				noLink: true,
			})
			.then(({ response }) => {
				asking = false;
				if (response === 1) quit();
				else if (response === 0) runHidden(quit);
			});
	});
}
