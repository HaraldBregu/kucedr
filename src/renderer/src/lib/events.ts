// Window events between renderer parts; a mistyped name would never fire, so all use these.
export const APP_EVENTS = {
	botChat: 'kucedr:bot-chat',
	botSetup: 'kucedr:bot-setup',
	dictate: 'kucedr:dictate',
	focusChatInput: 'kucedr:focus-chat-input',
	focusComposer: 'kucedr:focus-composer',
	newBot: 'kucedr:new-bot',
	newChat: 'kucedr:new-chat',
	openActivity: 'kucedr:open-activity',
	openBot: 'kucedr:open-bot',
	openExtension: 'kucedr:open-extension',
	searchChat: 'kucedr:search-chat',
	sessionCompacted: 'kucedr:session-compacted',
	sessionHistoryCleared: 'kucedr:session-history-cleared',
	showBrowser: 'kucedr:show-browser',
	showChat: 'kucedr:show-chat',
	showTerminal: 'kucedr:show-terminal',
} as const;
