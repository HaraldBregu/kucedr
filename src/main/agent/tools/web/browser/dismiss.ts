import { WORLD } from './autofill';
import { evaluate } from './frames';
import type { BrowserTab } from './pane';

const CODE = '(() => { const af = window.__kucedrAutofill; if (af) { af.hide(); af.pick = null; } })()';

export async function dismissAutofill(tab: BrowserTab): Promise<void> {
	if (tab.route !== 'direct') return;
	await tab.view.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code: CODE }]).catch(() => undefined);
	for (const world of tab.frameWorlds?.values() ?? []) await evaluate(tab, world, CODE).catch(() => undefined);
}
