import { app, dialog, type BrowserWindow, type MessageBoxOptions } from 'electron';
import type { RealtimeVoiceManager } from '../agent/realtime_voice/manager';
import type { AppState } from '../app_state';
import { loadTranslations } from '../i18n';
import { quitHold } from '../quit/held';
import { getLanguage } from '../settings_store';
import type { BotHarness } from './harness';
import { runHidden } from './hidden';
import { botLoops } from './loops';

// A quit while bots work asks first: keep them running hidden until they finish, quit anyway, which stops them, or cancel. It
// runs ahead of the other quit handlers and holds the quit meanwhile, so they wait for the quit that goes ahead.
// main: the window the question belongs to while it shows. A Mac brings it back for that, since macOS halts the whole app, bots
// too, for a question that belongs to no window.
export function guardQuit(appState: AppState, bots: Pick<BotHarness, 'stopHeld'>, busy: () => boolean, voice: Pick<RealtimeVoiceManager, 'stopAll'>, main: () => BrowserWindow | null): void {
	let decided = false;
	let asking = false;
	const quit = (): void => {
		decided = true;
		app.quit();
	};
	app.prependListener('before-quit', (event) => {
		const count = [...botLoops.values()].reduce((sum, loops) => sum + loops.length, 0);
		quitHold.held = !decided && count > 0;
		// Once a quit goes ahead the app is closing, so a bot that starts meanwhile does not hold it.
		decided ||= count === 0;
		if (!quitHold.held) return;
		event.preventDefault();
		appState.setQuitting(false);
		if (asking) return;
		asking = true;
		const lines = (loadTranslations(getLanguage(), 'main') as unknown as { notifications: { quit: Record<string, string> } })
			.notifications.quit;
		const question: MessageBoxOptions = {
			type: 'question',
			message: lines.message.replace('{{count}}', String(count)),
			detail: lines.detail,
			buttons: [lines.background, lines.quit, lines.cancel],
			defaultId: 0,
			cancelId: 2,
			noLink: true,
		};
		const win = main();
		const mac = process.platform === 'darwin';
		if (mac && win?.isMinimized()) win.restore();
		if (mac) win?.show();
		// One just brought back may not count as visible yet.
		void (win && (mac || win.isVisible()) ? dialog.showMessageBox(win, question) : dialog.showMessageBox(question)).then(({ response }) => {
			asking = false;
			quitHold.reopen &&= response === 1;
			if (response === 1) {
				bots.stopHeld();
				quit();
			} else if (response === 0) {
				// Nobody could end a voice conversation in a hidden window, and it keeps the microphone on.
				void voice.stopAll();
				runHidden(busy, quit);
			}
		});
	});
}
