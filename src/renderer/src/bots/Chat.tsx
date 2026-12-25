import { useMemo, useRef, useState, type ReactElement } from 'react';
import type { Editor } from '@tiptap/react';
import { ArrowUp, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { Bot } from '@shared/bot';
import type { TerminalProgram } from '@shared/terminal';
import { PromptEditor } from '@/components/prompt-editor';
import { Button } from '@/components/ui/button';
import { ChatContainerContent, ChatContainerRoot, ChatContainerScrollAnchor } from '@/components/ui/chat-container';
import { PromptInputAction, PromptInputActions } from '@/components/ui/prompt-input';
import { ScrollButton } from '@/components/ui/scroll-button';
import { useChatSession } from '@/contexts/chat-session';
import type { StickToBottomContext } from '@/hooks/use-stick-to-bottom';
import { Failed } from '@/pages/home/Failed';
import { Messages } from '@/pages/home/Messages';
import { Microphone } from '@/pages/home/Microphone';
import { Model } from '@/pages/home/Model';
import { Usage } from '@/pages/home/Usage';
import { AttachmentButton } from '@/pages/home/attachments/Button';
import { AttachmentTray } from '@/pages/home/attachments/Tray';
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

// The chat with one bot: its replies and a prompt with the files, dictation and model buttons of the main chat; a bot on a
// coding agent has that agent's controls in place of the model.
export function Chat({ bot, onSaved }: { readonly bot: Bot; readonly onSaved: (bot: Bot) => void }): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { sessionId } = useChatSession();
	const voice = useVoiceMode();
	const agent = useHomeAgent({ setMode: voice.updateMode });
	const scroll = useRef<StickToBottomContext>(null);
	useLatest(scroll, sessionId, agent.historyLoading);
	const [editor, setEditor] = useState<Editor | null>(null);
	const [library, setLibrary] = useState(false);
	const [model, setModel] = useState<{ providerId: string; modelId: string; contextWindow?: number }>();
	const files = useAttachments({ sessionId, harnessId: agent.harness?.id, model });
	const speech = useVoiceInput({ voice, editor, loading: agent.isLoading, onSettings: () => navigate('/settings/general/media/microphone'), model: (agent.bot ?? bot).transcription });
	const dictating = voice.voiceMode === 'dictation';
	const submit = (): void => void files.send(agent);
	const history = useMemo(() => agent.chatState.messages.flatMap((message) => (message.role === 'user' && message.content !== '' ? [message.content] : [])), [agent.chatState.messages]);
	const skillIds = useMemo(() => {
		for (const message of [...agent.chatState.messages].reverse()) {
			if (message.role === 'agent' && message.skillIds !== undefined) return message.skillIds;
		}
		return [];
	}, [agent.chatState.messages]);
	const messages = useMemo(() => (agent.opening ? [] : agent.chatState.messages.filter((message) => message.id !== welcomeMessage.id)), [agent.chatState.messages, agent.opening]);

	// A terminal chat shows its coding agent's own program; a read-only one from before chats kept their program stays a chat.
	if (agent.harness?.terminal && agent.harness.folder && (!agent.readOnly || agent.harness.program))
		return <Terminal key={sessionId} program={(agent.harness.program ?? agent.harness.id) as TerminalProgram} cwd={bot.folder ?? agent.harness.folder} session={sessionId} bot={bot.id} />;

	return (
		<>
			<div className="relative flex min-h-0 flex-1 flex-col">
				<ChatContainerRoot className="min-h-0 flex-1 p-0 [scrollbar-gutter:auto]" contextRef={scroll}>
					<ChatContainerContent className="mx-auto min-h-full w-full max-w-3xl gap-5 px-6 pt-6">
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
							coding={Boolean(bot.harness)}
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
				<div className="mx-auto w-full max-w-3xl px-4 pb-3">
					{files.error && (
						<p role="alert" className="mb-2 text-xs text-destructive">
							{files.error}
						</p>
					)}
					<RecorderError message={speech.error} actionLabel={speech.errorAction?.label} onAction={speech.errorAction?.action} />
					{agent.harness ? null : <ActiveSkills skillIds={skillIds} disabled={agent.isLoading} onRemove={agent.unloadSkill} />}
					<FollowUps followUps={agent.followUps} onRemove={agent.removeFollowUp} />
					{files.attachments.length > 0 ? (
						<div className="mb-2">
							<AttachmentTray attachments={files.attachments} onRemove={files.remove} />
						</div>
					) : null}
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
						onSubmit={submit}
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
						header={agent.replyTo ? <ReplyPreview name={bot.name} content={agent.replyTo.content} onCancel={agent.clearReply} /> : undefined}
						belowContent={
							<div className="flex items-center justify-between px-2 pb-2">
								<div className="flex items-center gap-1.5">
									{dictating ? null : (
										<AttachmentButton
											disabled={speech.busy || files.accept === ''}
											disabledReason={files.accept === '' ? t('slash.noFiles', "This model doesn't accept files.") : undefined}
											onLibrarySelect={() => setLibrary(true)}
											className="size-7 rounded-md"
										/>
									)}
									<Microphone disabled={speech.busy} />
								</div>
								<div className="flex min-w-0 items-center gap-1">
									<div className="flex min-w-0 items-center text-xs text-muted-foreground">
										{bot.harness ? (
											<Controls bot={bot} harness={bot.harness} onSaved={onSaved} input={agent.input} onInput={agent.setInput} />
										) : (
											<Model sessionId={sessionId} onContext={setModel} compact />
										)}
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
											hasAttachments={files.attachments.length > 0}
										/>
									) : null}
								</div>
							</div>
						}
						wrapperClassName="max-w-none rounded-xl border bg-card focus-within:ring-1 focus-within:ring-ring/25"
						detachedControls
						className="w-full"
						inputClassName="min-h-14 rounded-xl border-0 bg-transparent px-2 shadow-none focus-within:ring-0"
						trailingAction={
							<PromptInputActions className="justify-end gap-1.5">
								<VoiceButton
									onVoiceModeRequest={() => void speech.start()}
									disabled={speech.busy || agent.isLoading}
									disabledReason={speech.disabledReason}
									mode={speech.buttonMode}
									className="size-8 rounded-full [&_svg]:size-4"
								/>
								{agent.isLoading && (
									<PromptInputAction tooltip={t('composer.stop', 'Stop generation')}>
										<Button type="button" variant="ghost" size="icon" className="size-8 rounded-full" aria-label={t('composer.stop', 'Stop generation')} onClick={agent.stopResponse}>
											<Square className="size-4 fill-current" />
										</Button>
									</PromptInputAction>
								)}
								{(agent.input.trim() || (!agent.isLoading && files.attachments.length > 0)) && (
									<PromptInputAction tooltip={t('composer.send', 'Send message')} showTooltipWhenDisabled>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="size-8 rounded-full"
											aria-label={t('composer.send', 'Send message')}
											onClick={submit}
										>
											<ArrowUp className="size-5" />
										</Button>
									</PromptInputAction>
								)}
							</PromptInputActions>
						}
					/>
					<LibraryPicker open={library} onOpenChange={setLibrary} onSelect={files.addLibrary} />
				</div>
			)}
		</>
	);
}
