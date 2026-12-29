import { memo, useCallback, useEffect, useEffectEvent, useRef, useState, type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Markdown } from '@/components/prompt-kit/markdown';
import { useConfirmation } from '@/components/ui/confirmation';
import { Near } from '@/components/near';
import { useWhole } from '@/hooks/whole';
import type { BotAvatar } from '@shared/bot';
import type { HomeChatMessage } from './context/state';
import { AssistantMessage } from './components/AssistantMessage';
import { Fold } from './components/Fold';
import { markdownComponents } from './components/markdown';
import { Turn } from './components/Turn';

// How many of a chat's last messages are drawn when it opens, and how many more each time the user scrolls up to them.
const BATCH = 30;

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
	all,
	fold,
}: {
	readonly sessionId?: string;
	readonly messages: readonly HomeChatMessage[];
	readonly isLoading: boolean;
	readonly voiceMode: boolean;
	readonly activeAgentId?: string;
	readonly onEdit: (messageId: string, content: string) => Promise<boolean>;
	readonly onReply: (message: { id: string; content: string }) => void;
	readonly onRegenerate: (messageId: string) => Promise<boolean>;
	readonly onContinue: (prompt: string) => void;
	// The chat can be read but not written in: no edit, reply, regenerate or continue.
	readonly readOnly?: boolean;
	readonly coding?: boolean;
	// The bot the chat belongs to, shown on its replies.
	readonly bot?: { readonly name: string; readonly avatar: BotAvatar };
	readonly all?: boolean;
	// Long messages fold to their first lines, each with a button that shows it whole.
	readonly fold?: boolean;
}): ReactElement {
	const last = Math.max(0, messages.length - BATCH);
	const [drawn, setDrawn] = useState({ first: messages[0], from: last });
	// Another chat begins with another message; one read again while it is open does not. Once all of it was asked for, it stays that way.
	const same = drawn.first?.id === messages[0]?.id && drawn.first?.content === messages[0]?.content;
	if (!same || (all && drawn.from > 0)) setDrawn({ first: messages[0], from: all ? 0 : last });
	// An edit or a new reply further up cuts the chat: what is left of the drawn part stays alone first, so that the view keeps its place.
	const start = Math.min(drawn.from, Math.max(0, messages.length - 1));
	// The keys that go to the beginning of a chat find it drawn.
	const begin = useEffectEvent((event: KeyboardEvent): void => {
		if (event.key !== 'Home' && !(event.key === 'ArrowUp' && event.metaKey)) return;
		if (event.target instanceof Element && event.target.closest('[role="log"]')) flushSync(() => setDrawn({ first: messages[0], from: 0 }));
	});
	const whole = start === 0;
	useEffect(() => {
		if (whole) return;
		const press = (event: KeyboardEvent): void => begin(event);
		window.addEventListener('keydown', press);
		return () => window.removeEventListener('keydown', press);
	}, [whole]);
	useWhole(() => setDrawn({ first: messages[0], from: 0 }));
	const { t } = useTranslation();
	const { confirm, dialog } = useConfirmation();
	const latest = useRef({ messages, onEdit, onRegenerate });
	useEffect(() => {
		latest.current = { messages, onEdit, onRegenerate };
	});
	const edit = useCallback((messageId: string, content: string): Promise<boolean> => latest.current.onEdit(messageId, content), []);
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
			{start > 0 && <Near key={start} onNear={() => setDrawn({ first: messages[0], from: Math.max(0, start - BATCH) })} />}
			{messages.slice(start).map((message, offset) => {
				const index = start + offset;
				const previous = index > 0 ? messages[index - 1] : null;
				const showAssistantHeader = !previous || previous.role !== 'agent';
				const groupedAssistantClassName = showAssistantHeader ? undefined : '-mt-5';

				if (message.role === 'user') {
					const turn = (
						<Turn
							key={message.id}
							message={message}
							canEdit={!isLoading && !voiceMode && !readOnly && !coding}
							onEdit={edit}
						/>
					);
					return fold ? (
						<Fold key={message.id} end>
							{turn}
						</Fold>
					) : (
						turn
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

				const reply = (
					<AssistantMessage
						sessionId={sessionId}
						key={message.id}
						message={message}
						isStreaming={isLoading && message.id === activeAgentId}
						showHeader={showAssistantHeader}
						bot={bot}
						className={fold ? undefined : groupedAssistantClassName}
						onReply={readOnly ? undefined : onReply}
						canRegenerate={!isLoading && !voiceMode}
						onRegenerate={!readOnly && firstUser >= 0 && firstUser < index && (!coding || (message.state === 'error' && index === messages.length - 1)) ? regenerate : undefined}
						canAct={index === messages.length - 1 && message.state === 'completed' && !isLoading}
						onContinue={readOnly ? undefined : onContinue}
					/>
				);
				return fold ? (
					<Fold key={message.id} className={groupedAssistantClassName}>
						{reply}
					</Fold>
				) : (
					reply
				);
			})}
		</>
	);
});
