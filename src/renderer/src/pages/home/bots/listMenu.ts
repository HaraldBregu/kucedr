import type { TFunction } from 'i18next';
import type { AgentSessionSummary } from '@shared/agent_types';

// The menu of a bot's chat list, from a right-click on its header: the selected chats or all of them.
export function openBotListMenu({
	chats,
	picked,
	t,
	onNew,
	onSelectAll,
	onArchive,
	onDelete,
}: {
	readonly chats: AgentSessionSummary[];
	readonly picked: AgentSessionSummary[];
	readonly t: TFunction;
	readonly onNew: () => void;
	readonly onSelectAll: () => void;
	readonly onArchive: (targets: AgentSessionSummary[]) => void;
	readonly onDelete: (targets: AgentSessionSummary[]) => void;
}): void {
	// A chat from a chat app is listed while it waits for the user or is open, but is not one of the bot's own.
	const own = chats.filter((chat) => !chat.channelId);
	void window.win
		.showContextMenu([
			{ id: 'new', label: t('navigationBar.newChat', 'New chat') },
			{ type: 'separator' as const },
			{ id: 'select-all', label: t('bots.selectAll', 'Select all'), enabled: chats.length > 0 },
			...(picked.length
				? [
						{ id: 'archive', label: t('bots.archiveSelected', { count: picked.length, defaultValue: 'Archive {{count}} selected' }) },
						{ id: 'delete', label: t('bots.deleteSelected', { count: picked.length, defaultValue: 'Delete {{count}} selected' }) },
					]
				: []),
			{ type: 'separator' as const },
			{ id: 'archive-all', label: t('bots.archiveAll', 'Archive all'), enabled: own.length > 0 },
			{ id: 'delete-all', label: t('settings.chatHistory.deleteAll', 'Delete all chats'), enabled: own.length > 0 },
		])
		.then((action) => {
			if (action === 'new') onNew();
			if (action === 'select-all') onSelectAll();
			if (action === 'archive') onArchive(picked);
			if (action === 'delete') onDelete(picked);
			if (action === 'archive-all') onArchive(own);
			if (action === 'delete-all') onDelete(own);
		});
}
