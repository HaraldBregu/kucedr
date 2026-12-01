import { webFrame } from 'electron';
import { BrowserChannels } from '../shared/ipc_channels_definitions';
import { typedInvokeRaw, typedInvokeUnwrap, typedOn } from '../shared/ipc_types';
import type { BrowserPaneApi } from '../shared/browser';

export const browserPane: BrowserPaneApi = {
	state: () => typedInvokeUnwrap(BrowserChannels.state),
	command: (request) => typedInvokeUnwrap(BrowserChannels.command, request),
	view: (request) => {
		const zoom = webFrame.getZoomFactor();
		void typedInvokeRaw(
			BrowserChannels.view,
			request && {
				targetId: request.targetId,
				x: Math.round(request.x * zoom),
				y: Math.round(request.y * zoom),
				width: Math.round(request.width * zoom),
				height: Math.round(request.height * zoom),
			}
		);
	},
	onChanged: (callback) => typedOn(BrowserChannels.changed, callback),
	onManagePasswords: (callback) => typedOn(BrowserChannels.managePasswords, () => callback()),
	sources: () => typedInvokeUnwrap(BrowserChannels.sources),
	importData: (request) => typedInvokeUnwrap(BrowserChannels.importData, request),
	importPicked: (request) => typedInvokeUnwrap(BrowserChannels.importPicked, request),
	suggest: (text) => typedInvokeUnwrap(BrowserChannels.suggest, text),
	bookmarks: () => typedInvokeUnwrap(BrowserChannels.bookmarks),
	bookmarksAdd: (place) => typedInvokeUnwrap(BrowserChannels.bookmarksAdd, place),
	bookmarksUpdate: (url, place) => typedInvokeUnwrap(BrowserChannels.bookmarksUpdate, url, place),
	bookmarksDelete: (url) => typedInvokeUnwrap(BrowserChannels.bookmarksDelete, url),
	bookmarksClear: () => typedInvokeUnwrap(BrowserChannels.bookmarksClear),
	bookmarksExport: () => typedInvokeUnwrap(BrowserChannels.bookmarksExport),
	library: () => typedInvokeUnwrap(BrowserChannels.library),
	history: () => typedInvokeUnwrap(BrowserChannels.history),
	historyDelete: (url) => typedInvokeUnwrap(BrowserChannels.historyDelete, url),
	historyClear: () => typedInvokeUnwrap(BrowserChannels.historyClear),
	passwordsStatus: () => typedInvokeUnwrap(BrowserChannels.passwordsStatus),
	passwordsImport: () => typedInvokeUnwrap(BrowserChannels.passwordsImport),
	passwordsList: () => typedInvokeUnwrap(BrowserChannels.passwordsList),
	passwordsClear: () => typedInvokeUnwrap(BrowserChannels.passwordsClear),
	passwordsUpdate: (id, change) => typedInvokeUnwrap(BrowserChannels.passwordsUpdate, id, change),
	passwordsDelete: (id) => typedInvokeUnwrap(BrowserChannels.passwordsDelete, id),
	passwordsOffer: (targetId, answer) => typedInvokeUnwrap(BrowserChannels.passwordsOffer, targetId, answer),
	passwordsNever: () => typedInvokeUnwrap(BrowserChannels.passwordsNever),
	passwordsNeverRemove: (site) => typedInvokeUnwrap(BrowserChannels.passwordsNeverRemove, site),
	passwordsMatch: (targetId) => typedInvokeUnwrap(BrowserChannels.passwordsMatch, targetId),
	passwordsFill: (targetId, id) => typedInvokeUnwrap(BrowserChannels.passwordsFill, targetId, id),
	passwordsAdd: (change) => typedInvokeUnwrap(BrowserChannels.passwordsAdd, change),
	passwordsRestore: () => typedInvokeUnwrap(BrowserChannels.passwordsRestore),
	passwordsReveal: (id, passphrase) => typedInvokeUnwrap(BrowserChannels.passwordsReveal, id, passphrase),
	passwordsCopy: (id, passphrase) => typedInvokeUnwrap(BrowserChannels.passwordsCopy, id, passphrase),
	passwordsExport: (passphrase) => typedInvokeUnwrap(BrowserChannels.passwordsExport, passphrase),
	addressesList: () => typedInvokeUnwrap(BrowserChannels.addressesList),
	addressesSave: (id, values) => typedInvokeUnwrap(BrowserChannels.addressesSave, id, values),
	addressesDelete: (id) => typedInvokeUnwrap(BrowserChannels.addressesDelete, id),
	downloadAnswer: (targetId, answer) => typedInvokeUnwrap(BrowserChannels.downloadAnswer, targetId, answer),
	permissionAnswer: (targetId, answer) => typedInvokeUnwrap(BrowserChannels.permissionAnswer, targetId, answer),
	dangerContinue: (targetId) => typedInvokeUnwrap(BrowserChannels.dangerContinue, targetId),
	connections: () => typedInvokeUnwrap(BrowserChannels.connections),
	connectionsSet: (connections) => typedInvokeUnwrap(BrowserChannels.connectionsSet, connections),
	torFind: () => typedInvokeUnwrap(BrowserChannels.torFind),
	cursor: () => typedInvokeUnwrap(BrowserChannels.cursor),
	cursorSet: (enabled) => typedInvokeUnwrap(BrowserChannels.cursorSet, enabled),
};
