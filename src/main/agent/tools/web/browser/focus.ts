import type { BrowserTab } from './pane';

// The page acts as if it were on screen, so that the agent can work in a view nobody sees.
export function focus(tab: BrowserTab): void {
	void tab.view.webContents.debugger
		.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: !tab.resting })
		.catch(() => undefined);
}
