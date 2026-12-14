import { useMemo, type CSSProperties, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { PromptEditor } from '@/components/prompt-editor';
import { PromptSubmit } from '@/components/prompt-submit';
import { ChatContainerContent, ChatContainerRoot, ChatContainerScrollAnchor } from '@/components/ui/chat-container';
import { PromptInputActions } from '@/components/ui/prompt-input';
import { ScrollButton } from '@/components/ui/scroll-button';
import { useChatSession } from '@/contexts/chat-session';
import { Messages } from '@/pages/home/Messages';
import { welcomeMessage } from '@/pages/home/context';
import { useHomeAgent } from '@/pages/home/hooks';

const setMode = (): void => {};

// The chat with one bot: its replies and a text prompt.
export function Chat({ bot }: { readonly bot: Bot }): ReactElement {
	const { t } = useTranslation();
	const { sessionId } = useChatSession();
	const agent = useHomeAgent({ setMode });
	const messages = useMemo(() => agent.chatState.messages.filter((message) => message.id !== welcomeMessage.id), [agent.chatState.messages]);

	return (
		<>
			<header className="flex h-14 shrink-0 items-center gap-3 border-b border-border/60 px-4" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
				<BotAvatarView avatar={bot.avatar} className="size-8 shrink-0" />
				<h1 className="truncate text-sm font-medium">{bot.name}</h1>
			</header>
			<div className="relative flex min-h-0 flex-1 flex-col">
				<ChatContainerRoot className="min-h-0 flex-1 p-0 [scrollbar-gutter:auto]">
					<ChatContainerContent className="mx-auto min-h-full w-full max-w-3xl gap-5 px-6 pt-6">
						<Messages
							sessionId={sessionId}
							messages={messages}
							isLoading={agent.isLoading}
							voiceMode={false}
							activeAgentId={agent.chatState.activeAgentId}
							onEdit={agent.editUserMessage}
							onReply={agent.replyToMessage}
							onRegenerate={agent.regenerate}
							onContinue={agent.continueReply}
							readOnly={agent.readOnly}
							bot={agent.bot ?? bot}
						/>
						<ChatContainerScrollAnchor className="h-6" />
					</ChatContainerContent>
					<div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center">
						<ScrollButton type="button" aria-label="Scroll to latest" className="pointer-events-auto dark:bg-muted dark:hover:bg-accent" />
					</div>
				</ChatContainerRoot>
			</div>
			{agent.readOnly ? (
				<p className="px-4 pb-4 pt-3 text-center text-sm text-muted-foreground">
					{t('bots.readOnly', 'This chat is the bot working in the background. You can read it, not write in it.')}
				</p>
			) : (
				<div className="mx-auto w-full max-w-3xl px-4 pb-3">
					{/* ponytail: text only; files, dictation and the model picker stay in the main window */}
					<PromptEditor
						placeholder={t('bots.message', { name: bot.name, defaultValue: 'Message {{name}}' })}
						ariaLabel={t('bots.message', { name: bot.name, defaultValue: 'Message {{name}}' })}
						value={agent.input}
						onValueChange={agent.setInput}
						harness={agent.harness}
						isLoading={agent.isLoading}
						maxHeight={240}
						onSubmit={() => void agent.handleSubmit()}
						textareaRef={agent.inputRef}
						wrapperClassName="max-w-none"
						className="w-full"
						inputClassName="rounded-xl px-2"
						trailingAction={
							<PromptInputActions className="justify-end gap-1.5">
								{agent.isLoading && agent.input.trim() ? <PromptSubmit isLoading onAction={agent.stopResponse} /> : null}
								<PromptSubmit isLoading={agent.isLoading && !agent.input.trim()} disabled={!agent.isLoading && !agent.input.trim()} onAction={() => void agent.handleSubmit()} />
							</PromptInputActions>
						}
					/>
				</div>
			)}
		</>
	);
}
