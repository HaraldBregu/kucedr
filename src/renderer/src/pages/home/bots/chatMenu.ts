import type { TFunction } from 'i18next';
import type { AgentSessionSummary } from '@shared/agent_types';
import type { useConfirmation } from '@/components/ui/confirmation';
import { html } from '@/lib/html';
import { transcript } from '../transcript';
import { APP_EVENTS } from '@/lib/events';

// The context menu of a bot chat, shared by the main window's bot panel and the bots window.
export function openBotChatMenu({
	chat,
	title,
	coding,
	count,
	t,
	confirm,
	onNew,
	onRename,
	onLeave,
	onDelete,
	onError,
}: {
	readonly chat: AgentSessionSummary;
	readonly title: string;
	readonly coding: boolean;
	// More than one: the chat is one of that many selected, and the menu only deletes them.
	readonly count: number;
	readonly t: TFunction;
	readonly confirm: ReturnType<typeof useConfirmation>['confirm'];
	readonly onNew: () => void;
	readonly onRename: () => void;
	// The chat was archived.
	readonly onLeave: () => void;
	readonly onDelete: () => void;
	// Receives a key under settings.chatHistory.errors.
	readonly onError: (key: string) => void;
}): void {
	const fail = (key: string) => (): void => onError(key);
	void window.win
		.showContextMenu([
			{ id: 'new', label: t('navigationBar.newChat', 'New chat') },
			{ type: 'separator' as const },
			...(count > 1
				? [{ id: 'selection', label: t('settings.chatHistory.selectedCount', { total: count }), enabled: false }]
				: [
						{ id: 'rename', label: t('common.rename', 'Rename') },
						...(chat.program
							? []
							: [
									{ id: 'clear', label: t('settings.chatHistory.clear') },
									...(coding ? [] : [{ id: 'compact', label: t('settings.chatHistory.compact') }]),
								]),
						{ id: 'open-location', label: t('navigationBar.openLocation', 'Open location') },
						...(chat.program === 'shell'
							? []
							: [
									{ id: 'export:md', label: t('settings.chatHistory.exportMarkdown'), enabled: !chat.runStatus },
									{ id: 'export:html', label: t('settings.chatHistory.exportHtml'), enabled: !chat.runStatus },
									{ id: 'export:pdf', label: t('settings.chatHistory.exportPdf'), enabled: !chat.runStatus },
								]),
					]),
			{ type: 'separator' as const },
			...(count > 1 ? [] : [{ id: 'archive', label: t('settings.chatHistory.archive') }]),
			{ id: 'delete', label: t('common.delete', 'Delete') },
		])
		.then((action) => {
			if (action === 'new') onNew();
			if (action === 'rename') onRename();
			if (action === 'open-location') void window.agent.openSessionFolder(chat.id);
			if (action?.startsWith('export:')) {
				const format = action.slice(7) as 'md' | 'html' | 'pdf';
				void window.agent
					.getLastMessages(chat.id)
					.then((messages) => {
						const markdown = transcript(title, messages, {
							user: t('settings.chatHistory.exportUser'),
							assistant: t('settings.chatHistory.exportAssistant'),
						});
						return window.app.exportDocument(
							title.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'chat',
							format,
							format === 'md' ? markdown : html(title, markdown, true)
						);
					})
					.catch(fail('export'));
			}
			if (action === 'clear')
				void confirm({
					title: t('settings.chatHistory.clear', 'Clear chat'),
					description: t('settings.chatHistory.confirmClear', { title }),
					confirmLabel: t('common.clear', 'Clear'),
				}).then((confirmed) => {
					if (!confirmed) return;
					void window.agent
						.clearMessages(chat.id)
						.then(() => window.dispatchEvent(new CustomEvent(APP_EVENTS.sessionHistoryCleared, { detail: chat.id })))
						.catch(fail('clear'));
				});
			if (action === 'compact')
				void confirm({
					title: t('settings.chatHistory.compact'),
					description: t('settings.chatHistory.confirmCompact', { title }),
					confirmLabel: t('settings.chatHistory.compact'),
				}).then((confirmed) => {
					if (!confirmed) return;
					void window.agent
						.compactSession(chat.id)
						.then((result) => {
							if (result.status === 'compacted')
								window.dispatchEvent(new CustomEvent(APP_EVENTS.sessionCompacted, { detail: chat.id }));
						})
						.catch(fail('compact'));
				});
			if (action === 'archive') void window.agent.archiveSession(chat.id, true).then(onLeave).catch(fail('archive'));
			if (action === 'delete') onDelete();
		});
}
