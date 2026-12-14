import { useMemo, useState, type ReactElement } from 'react';
import { ArrowUp, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { PromptEditor } from '@/components/prompt-editor';
import { Button } from '@/components/ui/button';
import { ChatContainerContent, ChatContainerRoot, ChatContainerScrollAnchor } from '@/components/ui/chat-container';
import { PromptInputActions } from '@/components/ui/prompt-input';
import { ScrollButton } from '@/components/ui/scroll-button';
import { useChatSession } from '@/contexts/chat-session';
import { Harness } from '@/pages/home/Harness';
import { Messages } from '@/pages/home/Messages';
import { Model } from '@/pages/home/Model';
import { Usage } from '@/pages/home/Usage';
import { welcomeMessage } from '@/pages/home/context';
import { useHomeAgent } from '@/pages/home/hooks';

const setMode = (): void => {};

// The chat with one bot: its replies and a prompt with the buttons of the main chat, without files and dictation.
export function Chat({ bot }: { readonly bot: Bot }): ReactElement {
	const { t } = useTranslation();
	const { sessionId } = useChatSession();
	const agent = useHomeAgent({ setMode });
	const [model, setModel] = useState<{ providerId: string; modelId: string; contextWindow?: number }>();
	const messages = useMemo(() => agent.chatState.messages.filter((message) => message.id !== welcomeMessage.id), [agent.chatState.messages]);

	return (
		<>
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
						belowContent={
							<div className="flex items-center justify-end pt-0.5">
								<div className="flex min-w-0 items-center gap-1">
									<div className="flex min-w-0 items-center text-xs text-muted-foreground">
										{agent.harness ? <Harness harness={agent.harness} /> : <Model sessionId={sessionId} onContext={setModel} compact />}
									</div>
									{model?.modelId ? (
										<Usage
											className="h-7 rounded-md hover:bg-transparent"
											ringOnly
											providerId={model.providerId}
											modelId={model.modelId}
											contextWindow={model.contextWindow}
											messages={agent.chatState.messages}
											draft={agent.input}
											hasAttachments={false}
										/>
									) : null}
								</div>
							</div>
						}
						wrapperClassName="max-w-none"
						detachedControls
						className="w-full"
						inputClassName="min-h-14 rounded-xl px-2"
						trailingAction={
							<PromptInputActions className="justify-end gap-1.5">
								{agent.isLoading && (
									<Button type="button" variant="ghost" size="icon" className="size-8 rounded-full" aria-label="Stop generation" onClick={agent.stopResponse}>
										<Square className="size-4 fill-current" />
									</Button>
								)}
								{(!agent.isLoading || agent.input.trim()) && (
									<Button
										type="button"
										variant="ghost"
										size="icon"
										className="size-8 rounded-full"
										aria-label="Send message"
										disabled={!agent.input.trim()}
										onClick={() => void agent.handleSubmit()}
									>
										<ArrowUp className="size-5" />
									</Button>
								)}
							</PromptInputActions>
						}
					/>
				</div>
			)}
		</>
	);
}
