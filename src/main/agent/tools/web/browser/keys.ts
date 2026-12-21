import { pressed } from '../../../../../shared/pressed';
import { forward } from './forward';
import type { BrowserTab } from './pane';

export function watchKeys(tab: BrowserTab): void {
	const contents = tab.view.webContents;
	contents.on('before-input-event', (event, input) => {
		if (input.type !== 'keyDown') return;
		if (input.key === 'Escape' && contents.isLoading()) contents.stop();
		const shortcut = pressed(input, process.platform === 'darwin');
		if (shortcut?.target !== 'tab') return;
		event.preventDefault();
		if (!input.isAutoRepeat) void forward(tab.host, { id: shortcut.id, digit: shortcut.digit });
	});
}
