import { memo, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { UserMessage as Message } from '../context/state';
import { UserMessage } from './UserMessage';

export const Turn = memo(function Turn({
	message,
	canEdit,
	fold,
	onEdit,
}: {
	readonly message: Message;
	readonly canEdit: boolean;
	readonly fold?: boolean;
	readonly onEdit: (messageId: string, content: string) => Promise<boolean>;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<div data-chat-turn={message.id} data-chat-position={message.position}>
			{message.compaction && (
				<details className="mb-4 border-y border-border py-2 text-sm text-muted-foreground">
					<summary className="cursor-pointer">{t('settings.chatHistory.automaticallySummarized')}</summary>
					<p className="mt-2 whitespace-pre-wrap break-words">{message.compaction.summary}</p>
				</details>
			)}
			<UserMessage
				content={message.content}
				attachments={message.attachments}
				followUp={message.followUp}
				createdAtMs={message.createdAtMs}
				canEdit={canEdit}
				fold={fold}
				onEdit={(content) => onEdit(message.id, content)}
			/>
		</div>
	);
});
