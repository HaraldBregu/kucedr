import type { BrowserPaneCommand } from '../../../../../shared/browser';
import { library } from '../../../../browser/library';
import { isLocked } from '../../../../lock/state';
import { trail } from '../../../../browser/trail';
import { isPrivacyEnabled } from '../../../../privacy/state';
import { onion } from '../../../../shield/onion';
import { closeTab } from './close';
import { createTab } from './create';
import { dismissed } from './dismissed';
import { showEntries } from './entries';
import { findTab } from './find';
import { handoff } from './handoff';
import { inspect } from './inspect';
import { pane, paneEvents } from './pane';
import { place } from './place';
import { remember } from './remember';
import { reopen } from './reopen';
import { savePage } from './save';
import { strip } from './strip';
import { words } from './words';
import { zoom } from './zoom';

export async function command(request: BrowserPaneCommand): Promise<void> {
	if (isLocked()) return;
	const tab = request.targetId === undefined ? undefined : findTab(request.targetId);
	if (request.command === 'new') {
		const created = createTab(tab?.chat ?? request.chat, undefined, request.route);
		paneEvents.emit('change');
		if (request.url) await command({ targetId: created.id, command: 'navigate', url: request.url });
		return;
	}
	if (request.command === 'reopen') return reopen();
	if (!tab) throw new Error('This tab is closed.');
	const contents = tab.view.webContents;
	switch (request.command) {
		case 'back':
			await tab.ready;
			contents.navigationHistory.goBack();
			break;
		case 'forward':
			await tab.ready;
			contents.navigationHistory.goForward();
			break;
		case 'reload':
			await tab.ready;
			contents.reload();
			break;
		case 'hardReload':
			await tab.ready;
			contents.reloadIgnoringCache();
			break;
		case 'stop':
			contents.stop();
			break;
		case 'navigate': {
			const text = request.url?.trim() ?? '';
			const local = /^(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(text);
			const address = /^https?:\/\//i.test(text) || local || /^[^\s.]+(\.[^\s.]+)+(\/\S*)?$/.test(text);
			const url = !address
				? library().search.replace('%s', encodeURIComponent(text))
				: /^https?:\/\//i.test(text)
					? text
					: `${local ? 'http' : 'https'}://${text}`;
			if (!text || !URL.canParse(url)) throw new Error('Enter a web address or search words.');
			if ((tab.route === 'direct' || tab.route === 'private') && !isPrivacyEnabled() && onion(new URL(url).hostname))
				throw new Error(words().onionOutsideTor);
			await tab.ready;
			void contents.loadURL(url).catch(() => undefined);
			break;
		}
		case 'focus':
			tab.order = ++pane.order;
			break;
		case 'move':
			place(tab, request.index ?? Infinity);
			tab.order = ++pane.order;
			break;
		case 'close':
			remember(tab);
			closeTab(tab);
			break;
		case 'duplicate': {
			const copy = createTab(tab.chat, undefined, tab.route, tab.partition);
			copy.pending = trail(tab);
			place(copy, strip().indexOf(tab) + 1);
			break;
		}
		case 'pin':
			tab.pinned = !tab.pinned;
			break;
		case 'mute':
			contents.setAudioMuted(!contents.isAudioMuted());
			break;
		case 'zoomIn':
			zoom(tab, 'in');
			break;
		case 'zoomOut':
			zoom(tab, 'out');
			break;
		case 'zoomReset':
			zoom(tab, 'reset');
			break;
		case 'find':
			if (request.text) {
				contents.findInPage(request.text, { forward: !request.back, findNext: request.text !== tab.searched });
				tab.searched = request.text;
			} else {
				contents.stopFindInPage('keepSelection');
				tab.searched = undefined;
				tab.found = undefined;
			}
			break;
		case 'print':
			contents.print();
			break;
		case 'save':
			await savePage(tab);
			break;
		case 'inspect':
			inspect(tab);
			break;
		case 'entries':
			showEntries(tab, request.back === true);
			break;
		case 'handoff':
			await handoff(tab);
			break;
		case 'dismiss': {
			const url = tab.view.webContents.getURL();
			if (URL.canParse(url)) dismissed.add(new URL(url).hostname);
			break;
		}
	}
	paneEvents.emit('change');
}
