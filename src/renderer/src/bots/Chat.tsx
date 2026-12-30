import { useMemo, useRef, useState, type ReactElement } from 'react';
import type { Editor } from '@tiptap/react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { Bot } from '@shared/bot';
import type { ChatProgram } from '@shared/terminal';
import { PromptEditor } from '@/components/prompt-editor';
import { PromptSubmit } from '@/components/prompt-submit';
import { ChatContainerContent, ChatContainerRoot, ChatContainerScrollAnchor } from '@/components/ui/chat-container';
import { PromptInputActions } from '@/components/ui/prompt-input';
import { ScrollButton } from '@/components/ui/scroll-button';
import { useApp } from '@/contexts';
import { cn } from '@/lib/utils';
import { useChatSession } from '@/contexts/chat-session';
import type { StickToBottomContext } from '@/hooks/use-stick-to-bottom';
import { Failed } from '@/pages/home/Failed';
import { Messages } from '@/pages/home/Messages';
import { Model } from '@/pages/home/Model';
import { Usage } from '@/pages/home/Usage';
import { AttachmentButton } from '@/pages/home/attachments/Button';
import { AttachmentTray } from '@/pages/home/attachments/Tray';
import { Branch } from '@/pages/home/components/Branch';
import { Folder } from '@/pages/home/components/Folder';
import { FollowUps } from '@/pages/home/components/FollowUps';
import { LibraryPicker } from '@/pages/home/components/LibraryPicker';
import { RecorderError } from '@/pages/home/components/RecorderError';
import { ReplyPreview } from '@/pages/home/components/Reply';
import { ActiveSkills } from '@/pages/home/components/Skills';
import { VoiceButton } from '@/pages/home/components/VoiceButton';
import { welcomeMessage } from '@/pages/home/context';
import { useHomeAgent } from '@/pages/home/hooks';
import { useAttachments } from '@/pages/home/hooks/useAttachments';
import { useLatest } from '@/pages/home/hooks/useLatest';
import { useVoiceInput } from '@/pages/home/hooks/useVoiceInput';
import { useVoiceMode } from '@/pages/home/hooks/useVoiceMode';
import { Terminal } from '@/pages/home/terminal/Terminal';
import { Controls } from './Controls';

// The chat with one bot: its replies and a prompt with the files, dictation and model buttons of the main chat. The model list
// also picks a coding agent to answer in this chat in place of the bot's model, which then has that agent's controls beside it.
export function Chat({ bot }: { readonly bot: Bot }): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { chatFullWidth } = useApp();
	const chatWidth = !chatFullWidth && 'max-w-3xl';
	const { sessionId, setSessionId } = useChatSession();
	const voice = useVoiceMode();
	const agent = useHomeAgent({ setMode: voice.updateMode, bot: bot.id });
	const scroll = useRef<StickToBottomContext>(null);
	useLatest(scroll, sessionId, agent.historyLoading);
	const [editor, setEditor] = useState<Editor | null>(null);
	const [library, setLibrary] = useState(false);
	const [model, setModel] = useState<{ providerId: string; modelId: string; contextWindow?: number }>();
	const files = useAttachments({ sessionId, harnessId: agent.harness?.id, model });
	const speech = useVoiceInput({ voice, editor, sessionId, loading: agent.isLoading, onSend: () => void files.send(agent), onSettings: () => navigate('/settings/general/media/microphone'), model: (agent.bot ?? bot).transcription });
	const dictating = voice.voiceMode === 'dictation';
	const history = useMemo(() => agent.chatState.messages.flatMap((message) => (message.role === 'user' && message.content !== '' ? [message.content] : [])), [agent.chatState.messages]);
	const skillIds = useMemo(() => {
		for (const message of [...agent.chatState.messages].reverse()) {
			if (message.role === 'agent' && message.skillIds !== undefined) return message.skillIds;
		}
		return [];
	}, [agent.chatState.messages]);
	const messages = useMemo(() => (agent.opening ? [] : agent.chatState.messages.filter((message) => message.id !== welcomeMessage.id)), [agent.chatState.messages, agent.opening]);

	// A terminal chat shows its coding agent's own program or the user's shell; a read-only one from before chats kept their program stays a chat.
	if (agent.harness?.terminal && agent.harness.folder && (!agent.readOnly || agent.harness.program))
		return <Terminal key={sessionId} program={(agent.harness.program ?? agent.harness.id) as ChatProgram} cwd={bot.folder ?? agent.harness.folder} session={sessionId} bot={bot.id} />;

	return (
		<>
			<div className="relative flex min-h-0 flex-1 flex-col">
				<ChatContainerRoot className="min-h-0 flex-1 p-0 [scrollbar-gutter:auto]" contextRef={scroll}>
					<ChatContainerContent className={cn('mx-auto min-h-full w-full gap-5 px-6 pt-6', chatWidth)}>
						{agent.historyError && messages.length === 0 && <Failed onRetry={agent.retryHistory} />}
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
							coding={Boolean(agent.harness)}
							bot={agent.bot ?? bot}
						/>
						<ChatContainerScrollAnchor className="h-6" />
					</ChatContainerContent>
					<div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center">
						<ScrollButton type="button" aria-label={t('chat.scrollToLatest', 'Scroll to latest')} className="pointer-events-auto dark:bg-muted dark:hover:bg-accent" />
					</div>
				</ChatContainerRoot>
			</div>
			{/* A bot-to-bot or background-task chat has no prompt and nothing below it, nor one that may open as a terminal. */}
			{agent.readOnly || agent.opening ? null : (
				<div className={cn('relative mx-auto w-full px-4 pb-4', chatWidth)}>
					{files.error && (
						<p role="alert" className="mb-2 text-xs text-destructive">
							{files.error}
						</p>
					)}
					<RecorderError message={speech.error} actionLabel={speech.errorAction?.label} onAction={speech.errorAction?.action} />
					{agent.harness ? null : <ActiveSkills skillIds={skillIds} disabled={agent.isLoading} onRemove={agent.unloadSkill} />}
					<FollowUps followUps={agent.followUps} onRemove={agent.removeFollowUp} />
					<PromptEditor
						placeholder={t('bots.message', { name: bot.name, defaultValue: 'Message {{name}}' })}
						ariaLabel={t('bots.message', { name: bot.name, defaultValue: 'Message {{name}}' })}
						value={agent.input}
						onValueChange={agent.setInput}
						skillIds={skillIds}
						skills={bot.skills}
						harness={agent.harness}
						history={history}
						isLoading={agent.isLoading}
						maxHeight={240}
						onSubmit={speech.send}
						textareaRef={agent.inputRef}
						onEditorReady={setEditor}
						voiceMode={dictating ? voice.voiceMode : null}
						voiceElapsedMs={speech.elapsedMs}
						voiceMuted={speech.muted}
						voiceMediaStream={speech.stream}
						voiceAnalyser={null}
						voiceStatus={speech.status}
						voiceWaveformActive={!speech.busy && !speech.muted}
						onVoiceMutedChange={speech.setMuted}
						onVoiceCancel={() => void speech.cancel()}
						onVoiceConfirm={() => void speech.confirm()}
						onFilesChange={files.add}
						filesAccept={files.accept}
						header={agent.replyTo || files.attachments.length > 0 ? (
							<>
								{agent.replyTo ? <ReplyPreview name={bot.name} content={agent.replyTo.content} onCancel={agent.clearReply} /> : null}
								{files.attachments.length > 0 ? <AttachmentTray attachments={files.attachments} onRemove={files.remove} /> : null}
							</>
						) : undefined}
						leadingAction={dictating ? null : (
							<AttachmentButton
								disabled={speech.busy || files.accept === ''}
								disabledReason={files.accept === '' ? t('slash.noFiles', "This model doesn't accept files.") : undefined}
								onLibrarySelect={() => setLibrary(true)}
							/>
						)}
						footerContent={
							<div className="flex min-w-0 items-center gap-0.5 text-xs text-muted-foreground">
								<Controls sessionId={sessionId} input={agent.input} onInput={agent.setInput} />
								<Model sessionId={sessionId} onContext={setModel} compact />
							</div>
						}
						wrapperClassName="max-w-none"
						detachedControls
						className="w-full"
						trailingAction={
							<PromptInputActions className="justify-end gap-1.5">
								<VoiceButton
									onVoiceModeRequest={() => void speech.start()}
									disabled={speech.busy || agent.isLoading}
									disabledReason={speech.disabledReason}
									mode={speech.buttonMode}
									className="size-8 rounded-full [&_svg]:size-4"
								/>
								{agent.isLoading ? <PromptSubmit isLoading onAction={agent.stopResponse} /> : null}
								{!agent.isLoading || agent.input.trim() ? (
									<PromptSubmit isLoading={false} disabled={!agent.input.trim() && !files.attachments.length} onAction={speech.send} />
								) : null}
							</PromptInputActions>
						}
					/>
					<div className="flex items-start justify-end gap-2">
						<div className="mr-auto flex min-w-0 shrink-[999] items-start gap-1">
							<Folder sessionId={sessionId} />
							<Branch sessionId={sessionId} busy={agent.isLoading} onStart={setSessionId} />
						</div>
						{model?.modelId && !agent.harness ? (
							<Usage
								sessionId={sessionId}
								providerId={model.providerId}
								modelId={model.modelId}
								contextWindow={model.contextWindow}
								messages={agent.chatState.messages}
								draft={agent.input}
								hasAttachments={files.attachments.length > 0}
							/>
						) : null}
					</div>
					<LibraryPicker open={library} onOpenChange={setLibrary} onSelect={files.addLibrary} />
				</div>
			)}
		</>
	);
}
