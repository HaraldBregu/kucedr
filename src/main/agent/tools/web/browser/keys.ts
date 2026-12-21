import { pressed } from '../../../../../shared/pressed';
import { forward } from './forward';
import type { BrowserTab } from './pane';

export function watchKeys(tab: BrowserTab): void {
	const contents = tab.view.webContents;
	contents.on('before-input-event', (event, input) => {
		if (input.type !== 'keyDown') return;
		if (input.key === 'Escape' && contents.isLoading()) contents.stop();
		const shortcut = pressed(input, process.platform === 'darwin');
		if (!shortcut || (shortcut.target === 'page' && !input.code.startsWith('Numpad'))) return;
		event.preventDefault();
		if (!input.isAutoRepeat) void forward(tab.host, shortcut);
	});
}
