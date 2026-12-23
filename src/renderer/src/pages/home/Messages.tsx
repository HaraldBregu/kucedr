import { memo, useCallback, useEffect, useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Markdown } from '@/components/prompt-kit/markdown';
import { useConfirmation } from '@/components/ui/confirmation';
import type { BotAvatar } from '@shared/bot';
import type { HomeChatMessage } from './context/state';
import { AssistantMessage } from './components/AssistantMessage';
import { markdownComponents } from './components/markdown';
import { Turn } from './components/Turn';

export const Messages = memo(function Messages({
	sessionId,
	messages,
	isLoading,
	voiceMode,
	activeAgentId,
	onEdit,
	onReply,
	onRegenerate,
	onContinue,
	readOnly,
	coding,
	bot,
}: {
	readonly sessionId?: string;
	readonly messages: readonly HomeChatMessage[];
	readonly isLoading: boolean;
	readonly voiceMode: boolean;
	readonly activeAgentId?: string;
	readonly onEdit: (
		messageId: string,
		userOffsetFromEnd: number,
		content: string
	) => Promise<boolean>;
	readonly onReply: (message: { id: string; content: string }) => void;
	readonly onRegenerate: (messageId: string) => Promise<boolean>;
	readonly onContinue: (prompt: string) => void;
	// The chat can be read but not written in: no edit, reply, regenerate or continue.
	readonly readOnly?: boolean;
	readonly coding?: boolean;
	// The bot the chat belongs to, shown on its replies.
	readonly bot?: { readonly name: string; readonly avatar: BotAvatar };
}): ReactElement {
	const { t } = useTranslation();
	const { confirm, dialog } = useConfirmation();
	const latest = useRef({ messages, onEdit, onRegenerate });
	useEffect(() => {
		latest.current = { messages, onEdit, onRegenerate };
	});
	const edit = useCallback((messageId: string, content: string): Promise<boolean> => {
		const current = latest.current;
		const index = current.messages.findIndex((message) => message.id === messageId);
		return current.onEdit(
			messageId,
			current.messages.slice(index + 1).filter((message) => message.role === 'user').length,
			content
		);
	}, []);
	const regenerate = useCallback(
		async (messageId: string): Promise<void> => {
			const current = latest.current;
			const index = current.messages.findIndex((message) => message.id === messageId);
			const asked = current.messages.findLastIndex((message, at) => at < index && message.role === 'user');
			if (
				asked < current.messages.length - 2 &&
				!(await confirm({ title: t('chat.regenerate.title', 'Regenerate response?'), description: t('chat.regenerate.confirm'), confirmLabel: t('chat.regenerate.action', 'Regenerate') }))
			)
				return;
			if (latest.current.messages !== current.messages) return;
			await current.onRegenerate(messageId);
		},
		[confirm, t]
	);
	const firstUser = messages.findIndex((message) => message.role === 'user');
	return (
		<>
			{dialog}
			{messages.map((message, index) => {
				const previous = index > 0 ? messages[index - 1] : null;
				const showAssistantHeader = !previous || previous.role !== 'agent';
				const groupedAssistantClassName = showAssistantHeader ? undefined : '-mt-5';

				if (message.role === 'user') {
					return (
						<Turn
							key={message.id}
							message={message}
							canEdit={!isLoading && !voiceMode && !readOnly && !coding}
							onEdit={edit}
						/>
					);
				}

				if (message.role === 'summary') {
					return (
						<section
							key={message.id}
							aria-label={t('settings.chatHistory.summary')}
							className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground"
						>
							<p className="mb-1 text-xs font-medium uppercase tracking-wide text-foreground">
								{t('settings.chatHistory.summary')}
							</p>
							<Markdown
								className="min-w-0 max-w-full break-words [overflow-wrap:anywhere]"
								components={markdownComponents}
							>
								{message.content}
							</Markdown>
						</section>
					);
				}

				return (
					<AssistantMessage
						sessionId={sessionId}
						key={message.id}
						message={message}
						isStreaming={isLoading && message.id === activeAgentId}
						showHeader={showAssistantHeader}
						bot={bot}
						className={groupedAssistantClassName}
						onReply={readOnly ? undefined : onReply}
						canRegenerate={!isLoading && !voiceMode}
						onRegenerate={!readOnly && firstUser >= 0 && firstUser < index && (!coding || (message.state === 'error' && index === messages.length - 1)) ? regenerate : undefined}
						canAct={index === messages.length - 1 && message.state === 'completed' && !isLoading}
						onContinue={readOnly ? undefined : onContinue}
					/>
				);
			})}
		</>
	);
});
