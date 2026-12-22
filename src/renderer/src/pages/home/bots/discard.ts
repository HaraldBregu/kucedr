import type { TFunction } from 'i18next';
import type { AgentSessionSummary } from '@shared/agent_types';
import type { useConfirmation } from '@/components/ui/confirmation';
import { forgetDraft } from '../draft/forget';

// Deletes a bot's chats once the user confirms; resolves with the ids deleted, none when cancelled.
export async function discardBotChats({
	chats,
	t,
	confirm,
}: {
	readonly chats: readonly AgentSessionSummary[];
	readonly t: TFunction;
	readonly confirm: ReturnType<typeof useConfirmation>['confirm'];
}): Promise<string[]> {
	if (!chats.length) return [];
	const confirmed = await confirm({
		title: t('common.delete', 'Delete'),
		description:
			chats.length === 1
				? t('bots.confirmDeleteChat', {
						title: chats[0].title?.trim() || t('settings.chatHistory.untitled', 'Untitled'),
						defaultValue: 'Delete {{title}}?',
					})
				: t('settings.chatHistory.confirmDeleteCount', { count: chats.length }),
		confirmLabel: t('common.delete', 'Delete'),
	});
	if (!confirmed) return [];
	await Promise.all(chats.map((chat) => window.agent.deleteSession(chat.id).then(() => forgetDraft(chat.id))));
	return chats.map((chat) => chat.id);
}
