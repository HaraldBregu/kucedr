import type { TFunction } from 'i18next';
import type { AgentSessionSummary } from '@shared/agent_types';
import type { useConfirmation } from '@/components/ui/confirmation';
import { html } from '@/lib/html';
import { transcript } from '../transcript';

// The context menu of a bot chat, shared by the main window's bot panel and the bots window.
export function openBotChatMenu({
	chat,
	title,
	t,
	confirm,
	onRename,
	onLeave,
	onError,
}: {
	readonly chat: AgentSessionSummary;
	readonly title: string;
	readonly t: TFunction;
	readonly confirm: ReturnType<typeof useConfirmation>['confirm'];
	readonly onRename: () => void;
	// The chat was archived or deleted.
	readonly onLeave: () => void;
	// Receives a key under settings.chatHistory.errors.
	readonly onError: (key: string) => void;
}): void {
	const fail = (key: string) => (): void => onError(key);
	void window.win
		.showContextMenu([
			{ id: 'rename', label: t('common.rename', 'Rename') },
			{ id: 'clear', label: t('settings.chatHistory.clear') },
			{ id: 'compact', label: t('settings.chatHistory.compact') },
			{ id: 'open-location', label: t('navigationBar.openLocation', 'Open location') },
			{ id: 'export:md', label: t('settings.chatHistory.exportMarkdown'), enabled: !chat.runStatus },
			{ id: 'export:html', label: t('settings.chatHistory.exportHtml'), enabled: !chat.runStatus },
			{ id: 'export:pdf', label: t('settings.chatHistory.exportPdf'), enabled: !chat.runStatus },
			{ type: 'separator' as const },
			{ id: 'archive', label: t('settings.chatHistory.archive') },
			{ id: 'delete', label: t('common.delete', 'Delete') },
		])
		.then((action) => {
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
						.then(() => window.dispatchEvent(new CustomEvent('kucedr:session-history-cleared', { detail: chat.id })))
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
								window.dispatchEvent(new CustomEvent('kucedr:session-compacted', { detail: chat.id }));
						})
						.catch(fail('compact'));
				});
			if (action === 'archive') void window.agent.archiveSession(chat.id, true).then(onLeave).catch(fail('archive'));
			if (action === 'delete')
				void confirm({
					title: t('common.delete', 'Delete'),
					description: t('bots.confirmDeleteChat', { title, defaultValue: 'Delete {{title}}?' }),
					confirmLabel: t('common.delete', 'Delete'),
				}).then((confirmed) => {
					if (confirmed) void window.agent.deleteSession(chat.id).then(onLeave).catch(fail('delete'));
				});
		});
}
