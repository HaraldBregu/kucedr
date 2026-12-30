import i18next from 'i18next';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { openChat } from '@/chat/open';
import type { ChatMode } from '@/contexts/chat-mode';
import {
	DEFAULT_CHAT_SESSION_ID,
	persistChatSessionId,
	useChatSession,
} from '@/contexts/chat-session';
import type { AgentResponseEvent } from '@/lib/compat';
import type { AgentFollowUp, AgentSessionSnapshot } from '@shared/agent_types';
import { escapeMarkdown } from '@/lib/escape';
import { playSound } from '@/lib/sounds/play';
import { unescapeMarkdown } from '@/lib/unescape';
import { formatReplyMessage } from '@shared/reply';
import { historyToChatMessages, useHomeAgentContext, type AgentMessage } from '../context';
import { expandTaskCommand } from './commands';
import { filesToAgentInput } from './files';
import { moveDraftAttachments } from '../attachments/move';
import { attachmentPath } from '../attachments/path';
import { keepUnsent } from '../bots/keep';
import { newChat as newBotChat } from '../bots/start';
import { DEFAULT_EFFORT } from '../effort/default';
import { readEffort } from '../effort/read';
import { readPick } from '../pick/read';
import { savePick } from '../pick/save';
import { moveDraft } from '../draft/move';
import { readDraft } from '../draft/read';
import { revise } from '../draft/revise';
import { saveDraft } from '../draft/save';
import { providerModels, providers } from '@/lib/providers';
import { modelEfforts } from '@shared/effort';
import { resolveModelMetadata } from '@shared/metadata';
import { trimMessage } from '@shared/trim';
import { active } from '@/spaces/active';
import { APP_EVENTS } from '@/lib/events';
import { MAIN_AGENT_ID as HOME_AGENT_ID } from '@shared/agent_types';

type WindowWithOptionalAgent = Window & {
	agent?: Window['agent'];
};

type FollowUp = AgentFollowUp & { readonly held?: boolean };

type SentRun = {
	sessionId: string;
	followUps: FollowUp[];
	waiting?: string;
	giveBack: (sessionId: string, back: (current: string) => string, replyTo?: Pick<AgentMessage, 'id' | 'content'>) => boolean;
};

const sentRuns = new Map<string, SentRun>();

const DRAFT_DELAY_MS = 400;

function getAgentApi(): Window['agent'] | undefined {
	return (window as WindowWithOptionalAgent).agent;
}

// A message stays the draft of its chat until its run starts, but the prompt no longer shows it.
function isWaiting(sessionId: string, draft: string): boolean {
	return [...sentRuns.values()].some((run) => run.sessionId === sessionId && run.waiting === draft);
}

export function openDraft(sessionId: string, workspace?: string): string {
	const draft = readDraft(sessionId, workspace);
	return isWaiting(sessionId, draft) ? '' : draft;
}

function messageId(prefix: string): string {
	return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// bot: the one the chat was opened for, when the page knows it; leave: opens another chat in place of a bot's that was deleted.
export function useHomeAgent({
	setMode,
	bot: openedFor,
	leave,
}: {
	readonly setMode: (mode: ChatMode) => void;
	readonly bot?: string;
	readonly leave?: (next?: { readonly bot: string; readonly session: string }) => void;
}) {
	const { chatState, dispatchChat } = useHomeAgentContext();
	const { sessionId, setSessionId } = useChatSession();
	const [started, setStarted] = useState<{ sessionId: string; by?: string; channel?: boolean; harness?: AgentSessionSnapshot['harness']; bot?: AgentSessionSnapshot['bot'] }>();
	const botId = openedFor ?? (started?.sessionId === sessionId ? started.bot?.id : undefined);
	const adoptedSessionIdRef = useRef<string | undefined>(undefined);
	const [input, setInput] = useState(() => openDraft(sessionId));
	const draftRef = useRef({ sessionId, text: input, dirty: false });
	const workspaceRef = useRef(active.id);
	const flushDraft = useCallback((): void => {
		const draft = draftRef.current;
		if (!draft.dirty) return;
		draft.dirty = false;
		saveDraft(draft.sessionId, draft.text, workspaceRef.current);
	}, []);
	const [replyTo, setReplyTo] = useState<Pick<AgentMessage, 'id' | 'content'> | null>(null);
	const [isLoading, setIsLoading] = useState(false);
	const [historyLoading, setHistoryLoading] = useState(false);
	const [historyError, setHistoryError] = useState(false);
	const [historyAttempt, setHistoryAttempt] = useState(0);
	const retryHistory = useCallback(() => setHistoryAttempt((attempt) => attempt + 1), []);
	const unreadRunRef = useRef(false);
	const wokenRunIdRef = useRef<string | undefined>(undefined);
	const requestIdRef = useRef(0);
	const requestActiveRef = useRef(false);
	const activeRunIdRef = useRef<string | undefined>(undefined);
	const sentRunIdsRef = useRef(new Set<string>());
	const stoppedRunIdsRef = useRef(new Set<string>());
	const localInteractionRef = useRef(false);
	const failedSessionRef = useRef<string | undefined>(undefined);
	const inputRef = useRef<HTMLTextAreaElement>(null);
	const resolvedSessionRef = useRef<{ requestId: number; sessionId: string } | undefined>(
		undefined
	);
	const currentSessionIdRef = useRef(sessionId);
	const shownSessionIdRef = useRef<string | undefined>(undefined);
	const elsewhereRunIdRef = useRef<string | undefined>(undefined);
	const [followUps, setFollowUps] = useState<FollowUp[]>([]);
	const followUpsRef = useRef<FollowUp[]>([]);
	const sendPromptRef = useRef<
		(prompt: string, files?: File[], options?: { preserveInput?: boolean; back?: (current: string) => string }) => Promise<boolean>
	>(undefined);
	const updateFollowUps = useCallback((next: FollowUp[]): void => {
		followUpsRef.current = next;
		setFollowUps(next);
	}, []);
	const restoreFollowUps = useCallback((): void => {
		const queued = escapeMarkdown(followUpsRef.current.map((followUp) => followUp.text).join('\n\n'));
		if (!queued) return;
		updateFollowUps([]);
		setInput((current) => [queued, current].filter(Boolean).join('\n\n'));
	}, [updateFollowUps]);
	const sendFollowUps = useCallback((): void => {
		const queued = followUpsRef.current.map((followUp) => followUp.text).join('\n\n');
		if (!queued) return;
		updateFollowUps([]);
		const back = (current: string): string => [escapeMarkdown(queued), current].filter(Boolean).join('\n\n');
		window.setTimeout(
			() => void sendPromptRef.current?.(queued, [], { preserveInput: true, back }),
			0
		);
	}, [updateFollowUps]);
	const giveBack = useCallback<SentRun['giveBack']>((id, back, reply) => {
		if (currentSessionIdRef.current !== id) return false;
		setInput(back);
		if (reply) setReplyTo((current) => current ?? reply);
		return true;
	}, []);
	const leaveFollowUps = useCallback((): void => {
		const left = followUpsRef.current.filter((followUp) => !followUp.held);
		const run = [...sentRuns.values()].findLast((item) => item.sessionId === draftRef.current.sessionId);
		if (run && left.length > 0) run.followUps = left;
	}, []);
	useEffect(() => {
		currentSessionIdRef.current = sessionId;
		unreadRunRef.current = false;
		elsewhereRunIdRef.current = undefined;
		leaveFollowUps();
		updateFollowUps([...sentRuns.values()].flatMap((run) => (run.sessionId === sessionId ? run.followUps.splice(0) : [])));
		setReplyTo(null);
		flushDraft();
		workspaceRef.current = active.id;
		for (const run of sentRuns.values()) if (run.sessionId === sessionId) run.giveBack = giveBack;
		if (adoptedSessionIdRef.current !== sessionId) setInput(openDraft(sessionId));
		adoptedSessionIdRef.current = undefined;
	}, [flushDraft, giveBack, leaveFollowUps, sessionId, updateFollowUps]);
	useEffect(() => {
		const text = [...followUpsRef.current.flatMap((followUp) => (followUp.held ? [escapeMarkdown(followUp.text)] : [])), input].filter(Boolean).join('\n\n');
		draftRef.current = {
			sessionId: resolvedSessionRef.current?.sessionId ?? sessionId,
			text,
			dirty: Boolean(text) || !isWaiting(sessionId, readDraft(sessionId)),
		};
		const timer = window.setTimeout(flushDraft, DRAFT_DELAY_MS);
		return () => window.clearTimeout(timer);
	}, [flushDraft, followUps, input, sessionId]);
	useEffect(() => {
		window.addEventListener('beforeunload', flushDraft);
		return () => {
			window.removeEventListener('beforeunload', flushDraft);
			flushDraft();
		};
	}, [flushDraft]);

	const focusInput = useCallback((): void => {
		inputRef.current?.focus();
	}, []);

	const switchToTyping = useCallback((): void => {
		setMode('chat');
		window.requestAnimationFrame(focusInput);
	}, [focusInput, setMode]);

	const replyToMessage = useCallback(
		(message: Pick<AgentMessage, 'id' | 'content'>): void => {
			if (!message.content.trim()) return;
			setReplyTo({ id: message.id, content: message.content.trim() });
			switchToTyping();
		},
		[switchToTyping]
	);

	const clearReply = useCallback((): void => {
		setReplyTo(null);
		switchToTyping();
	}, [switchToTyping]);

	const stopResponse = useCallback((): void => {
		const runId = activeRunIdRef.current;
		activeRunIdRef.current = undefined;
		resolvedSessionRef.current = undefined;
		requestIdRef.current += 1;
		requestActiveRef.current = false;
		setIsLoading(false);
		if (runId) {
			stoppedRunIdsRef.current.add(runId);
			void getAgentApi()
				?.cancel(runId)
				.then((cancelled) => {
					if (!cancelled && !sentRunIdsRef.current.has(runId)) retryHistory();
				})
				.catch(() => undefined);
		}
		dispatchChat({ type: 'cancel_active', completedAtMs: Date.now() });
		restoreFollowUps();
		if (unreadRunRef.current) retryHistory();
	}, [dispatchChat, restoreFollowUps, retryHistory]);

	const sendPrompt = useCallback(
		async (
			prompt: string,
			files: File[] = [],
			sendOptions: {
				preserveInput?: boolean;
				// Puts what a person wrote elsewhere than in the prompt into it when it is refused.
				back?: (current: string) => string;
				onUnsent?: (shown: boolean) => void;
				replyTo?: Pick<AgentMessage, 'id' | 'content'>;
				replaceMessageId?: string;
				resend?: boolean;
			} = {}
		): Promise<boolean> => {
			const trimmed = expandTaskCommand(trimMessage(prompt));
			if (!trimmed && files.length === 0 && !sendOptions.replaceMessageId) return false;
			const displayContent = formatReplyMessage(trimmed, sendOptions.replyTo?.content);

			// An edit first waits for a stopped run to end; with another chat open by then, its reply starts out of sight.
			const here = currentSessionIdRef.current === sessionId;
			const requestId = here ? requestIdRef.current + 1 : -1;
			const replaced = (): boolean => here && requestIdRef.current !== requestId;
			const runId = crypto.randomUUID();
			const workspaceId = workspaceRef.current;
			if (here) {
				requestIdRef.current = requestId;
				requestActiveRef.current = true;
				activeRunIdRef.current = runId;
				localInteractionRef.current = true;
			}
			sentRunIdsRef.current.add(runId);
			const run: SentRun = { sessionId, followUps: [], giveBack };
			sentRuns.set(runId, run);
			const submittedAtMs = Date.now();
			const held = draftRef.current.text;
			let ran = false;
			// A run can also fail before it saved a message with files, after the draft was cleared.
			const restoreDraft = (): void => {
				if ((sendOptions.preserveInput && !sendOptions.back) || (ran && run.waiting === undefined)) return;
				const kept = readDraft(sessionId, workspaceId);
				const back = sendOptions.back ?? ((current: string): string => [held, current].filter(Boolean).join('\n\n'));
				const shown = run.giveBack(sessionId, back, sendOptions.replyTo);
				const quote = shown ? '' : escapeMarkdown(formatReplyMessage('', sendOptions.replyTo?.content));
				saveDraft(sessionId, `${quote}${back(kept === run.waiting ? '' : kept)}`, workspaceId);
				run.waiting = undefined;
				sendOptions.onUnsent?.(shown);
			};
			const clearDraft = (): void => {
				if (run.waiting === undefined) return;
				if (readDraft(sessionId, workspaceId) === run.waiting) saveDraft(sessionId, '', workspaceId);
				run.waiting = undefined;
			};

			if (!sendOptions.preserveInput) {
				flushDraft();
				run.waiting = readDraft(sessionId, workspaceId);
				draftRef.current = { sessionId, text: '', dirty: false };
				setInput('');
				setReplyTo(null);
			}
			if (here) setIsLoading(true);
			const agentMessageId = messageId('agent');
			if (sendOptions.replaceMessageId) {
				dispatchChat({
					type: 'resubmit_user_message',
					messageId: sendOptions.replaceMessageId,
					...(sendOptions.resend ? { userMessageId: `user-${runId}` } : {}),
					content: displayContent,
					agentMessageId,
					submittedAtMs,
				});
			} else {
				dispatchChat({
					type: 'submit_user_message',
					userMessageId: `user-${runId}`,
					agentMessageId,
					content: displayContent,
					attachments: files.map((file) => ({
						type: 'attachment',
						kind: file.type.startsWith('image/')
							? 'image'
							: file.type === 'application/pdf'
								? 'document'
								: 'text',
						name: file.name,
						mimeType: file.type || 'application/octet-stream',
						bytes: file.size,
						...(attachmentPath(file) ? { path: attachmentPath(file) } : {}),
						file,
					})),
					submittedAtMs,
				});
			}

			const agent = getAgentApi();
			if (!agent) {
				activeRunIdRef.current = undefined;
				requestActiveRef.current = false;
				setIsLoading(false);
				dispatchChat({
					type: 'error_active',
					errorText: i18next.t('chat.errors.unavailable', 'Agent API is unavailable.'),
					completedAtMs: Date.now(),
				});
				restoreDraft();
				return false;
			}

			try {
				const inputFiles = files.length > 0 ? await filesToAgentInput(files) : [];
				if (replaced()) return false;
				const [defaultProvider, defaultModel] = await Promise.all([
					agent.getProvider?.(),
					agent.getModelId?.(),
				]);
				if (replaced()) return false;
				const pick = readPick(sessionId);
				const chosen = pick ?? (await agent.getSessionModel(sessionId).catch(() => undefined));
				if (replaced()) return false;
				const selectedProvider = chosen ? { id: chosen.providerId } : defaultProvider;
				const selectedModel = chosen ? chosen.modelId : defaultModel;
				const savedEffort = readEffort(selectedProvider?.id ?? '', selectedModel ?? '');
				const llmModel = providerModels(selectedProvider?.id ?? '', 'llm').find((model) => model.id === selectedModel);
				const strict = resolveModelMetadata(
					llmModel,
					providers().find((provider) => provider.id === selectedProvider?.id),
					selectedModel ?? ''
				)?.effort?.strict;
				const selectedEffort = strict && savedEffort
					? modelEfforts(llmModel?.metadata).includes(savedEffort) ? savedEffort : undefined
					: savedEffort;
				const effort = selectedEffort ?? (strict ? undefined : DEFAULT_EFFORT);
				const runtimeOptions = {
					...(effort ? { effort } : {}),
					runId,
					sessionId,
					workspaceId,
					...(botId ? { bot: botId } : {}),
					...(pick ? { providerId: pick.providerId, model: pick.modelId } : {}),
					...(sendOptions.replyTo ? { replyTo: sendOptions.replyTo.content } : {}),
					...(sendOptions.replaceMessageId && !sendOptions.resend
						? { reuseLastUserMessage: true }
						: {}),
					...(!sendOptions.preserveInput || sendOptions.resend ? { draft: true } : {}),
					...(inputFiles.length > 0 ? { files: inputFiles } : {}),
				};
				let response = '';
				let stopped = false;
				let resolvedSessionId = sessionId;
				const isCurrentSession = (): boolean =>
					currentSessionIdRef.current === resolvedSessionId ||
					(requestIdRef.current === requestId && currentSessionIdRef.current === sessionId);
				let thinkingSoundPlayed = false;
				let responseSoundPlayed = false;
				const onEvent = (event: AgentResponseEvent): void => {
					if (event.agentId !== HOME_AGENT_ID) return;
					ran = !(event.type === 'run_finished' && event.unsaved);
					if (event.type === 'run_finished') stopped = event.stopReason === 'cancelled';
					if (event.type === 'follow_up') {
						updateFollowUps(
							followUpsRef.current.filter((followUp) => followUp.id !== event.id)
						);
						run.followUps = run.followUps.filter((followUp) => followUp.id !== event.id);
					}
					if (event.type === 'run_started') {
						clearDraft();
						resolvedSessionId = event.sessionId;
						run.sessionId = event.sessionId;
						if (pick) savePick(sessionId);
						if (event.sessionId !== sessionId) {
							resolvedSessionRef.current = { requestId, sessionId: event.sessionId };
							if (currentSessionIdRef.current === sessionId) {
								persistChatSessionId(event.sessionId);
								draftRef.current = {
									...draftRef.current,
									sessionId: event.sessionId,
									dirty: Boolean(draftRef.current.text),
								};
								flushDraft();
							}
						}
					}
					if (
						event.runId === runId &&
						requestIdRef.current === requestId &&
						(currentSessionIdRef.current === sessionId ||
							currentSessionIdRef.current === resolvedSessionId)
					) {
						if (event.type === 'run_started' && !thinkingSoundPlayed) {
							thinkingSoundPlayed = true;
							playSound('thinking');
						}
						if (event.type === 'tool_call_start') playSound('tool');
						if (
							event.type === 'run_finished' &&
							event.stopReason === 'end_turn' &&
							event.outputChars > 0 &&
							!responseSoundPlayed
						) {
							responseSoundPlayed = true;
							playSound('response');
						}
					}
					if (event.type === 'text_delta') response += event.delta;
					if (isCurrentSession() && !stoppedRunIdsRef.current.has(runId)) {
						dispatchChat({ type: 'apply_response_event', event, receivedAtMs: Date.now() });
					}
				};
				playSound('send');
				response = await agent.send(trimmed, runtimeOptions, onEvent);
				if (ran) clearDraft();
				const shown = activeRunIdRef.current === runId;
				if (shown) activeRunIdRef.current = undefined;
				if (requestIdRef.current === requestId) requestActiveRef.current = false;
				if (isCurrentSession() && !stoppedRunIdsRef.current.has(runId)) {
					setIsLoading(false);
					dispatchChat({ type: 'complete_active', response, completedAtMs: Date.now() });
				}
				if (shown && isCurrentSession()) {
					if (stopped) restoreFollowUps();
					if (followUpsRef.current.length > 0) sendFollowUps();
					else if (unreadRunRef.current) retryHistory();
				}
				return true;
			} catch (error) {
				const shown = activeRunIdRef.current === runId;
				if (shown) activeRunIdRef.current = undefined;
				if (requestIdRef.current === requestId) requestActiveRef.current = false;
				if (currentSessionIdRef.current === sessionId && !stoppedRunIdsRef.current.has(runId)) {
					if (shown) restoreFollowUps();
					setIsLoading(false);
					const message = error instanceof Error ? error.message : i18next.t('chat.errors.request', 'Agent request failed.');
					dispatchChat({
						type: 'error_active',
						errorText: message,
						completedAtMs: Date.now(),
						unsent: !sendOptions.replaceMessageId || sendOptions.resend,
					});
					failedSessionRef.current = resolvedSessionRef.current?.sessionId;
					if (shown && unreadRunRef.current) retryHistory();
				}
				return false;
			} finally {
				sentRuns.delete(runId);
				if (ran) keepUnsent(sessionId, { bot: undefined });
				if (run.followUps.length > 0)
					saveDraft(run.sessionId, [...run.followUps.map((followUp) => escapeMarkdown(followUp.text)), readDraft(run.sessionId, workspaceId)].filter(Boolean).join('\n\n'), workspaceId);
				restoreDraft();
				if (!ran && (!sendOptions.replaceMessageId || sendOptions.resend))
					dispatchChat({ type: 'mark_unsent', messageId: agentMessageId });
				const resolved = resolvedSessionRef.current;
				if (resolved?.requestId === requestId) {
					resolvedSessionRef.current = undefined;
					flushDraft();
					moveDraft(sessionId, resolved.sessionId);
					moveDraftAttachments(sessionId, resolved.sessionId);
					if (currentSessionIdRef.current === sessionId) {
						adoptedSessionIdRef.current = resolved.sessionId;
						setOpened(resolved.sessionId);
						setSessionId(resolved.sessionId);
					}
				}
			}
		},
		[botId, dispatchChat, flushDraft, giveBack, restoreFollowUps, retryHistory, sendFollowUps, sessionId, setSessionId, updateFollowUps]
	);
	useEffect(() => {
		sendPromptRef.current = sendPrompt;
	}, [sendPrompt]);

	const removeFollowUp = useCallback(
		(id: string): void => {
			const remove = (): void =>
				updateFollowUps(followUpsRef.current.filter((followUp) => followUp.id !== id));
			if (followUpsRef.current.some((followUp) => followUp.id === id && followUp.held)) {
				remove();
				return;
			}
			const runId = activeRunIdRef.current;
			if (!runId) return;
			void getAgentApi()
				?.cancelFollowUp(runId, id)
				.then((removed) => {
					if (removed) remove();
				})
				.catch(() => undefined);
		},
		[updateFollowUps]
	);

	const unloadSkill = useCallback(
		(skillId: string): void => {
			void sendPrompt(`/skill off ${skillId}`, [], { preserveInput: true });
		},
		[sendPrompt]
	);

	const continueReply = useCallback(
		(prompt: string): void => {
			void sendPrompt(prompt, [], { preserveInput: true });
		},
		[sendPrompt]
	);

	const editStored = useCallback(
		async (messageId: string, content?: string): Promise<boolean | undefined> => {
			const agent = getAgentApi();
			if (!agent) return false;
			const { messages, activeRun } = await agent.getSessionSnapshot(sessionId);
			const stored = historyToChatMessages(messages).filter((message) => message.role === 'user');
			const at = stored.findIndex(({ id }) => id === messageId);
			if (at < 0) return undefined;
			if (
				(!activeRun || activeRun.status === 'cancelling') &&
				stored.every(({ id }) => chatState.messages.some((message) => message.id === id))
			)
				return agent.editUserMessage(sessionId, stored.length - 1 - at, content);
			retryHistory();
			return false;
		},
		[chatState.messages, retryHistory, sessionId]
	);

	const editUserMessage = useCallback(
		async (messageId: string, content: string): Promise<boolean> => {
			const index = chatState.messages.findIndex((message) => message.id === messageId);
			const [user, reply] = chatState.messages.slice(index, index + 2);
			if (user?.role === 'user' && reply?.role === 'agent' && reply.unsent) {
				const files = (user.attachments ?? []).flatMap((attachment) => attachment.file ?? []);
				const back = (current: string): string =>
					[escapeMarkdown(content), trimMessage(unescapeMarkdown(current)) === user.content ? '' : current].filter(Boolean).join('\n\n');
				void sendPrompt(content, files, { replaceMessageId: messageId, preserveInput: true, back, resend: true });
				return true;
			}
			if (!(await editStored(messageId, content))) return false;
			void sendPrompt(content, [], { replaceMessageId: messageId, preserveInput: true });
			return true;
		},
		[chatState.messages, editStored, sendPrompt]
	);

	const regenerate = useCallback(
		async (agentMessageId: string): Promise<boolean> => {
			const index = chatState.messages.findIndex((message) => message.id === agentMessageId);
			const user = chatState.messages.slice(0, index).findLast((message) => message.role === 'user');
			if (user?.role !== 'user') return false;
			const edited = await editStored(user.id);
			const resend = edited === undefined && user === chatState.messages.findLast((message) => message.role === 'user');
			if (!edited && !resend) return false;
			return sendPrompt(
				user.content,
				resend ? (user.attachments ?? []).flatMap((attachment) => attachment.file ?? []) : [],
				{ replaceMessageId: user.id, preserveInput: true, resend }
			);
		},
		[chatState.messages, editStored, sendPrompt]
	);

	// useEffect(() => {
	// 	const agent = getAgentApi();
	// 	if (!agent) return;
	//
	// 	const offResponse = agent.onResponse((event: AgentResponseEvent) => {
	// 		if (!requestActiveRef.current) return;
	// 		if (event.agentId !== HOME_AGENT_ID) return;
	// 		dispatchChat({ type: 'apply_response_event', event, receivedAtMs: Date.now() });
	// 	});
	//
	// 	return () => {
	// 		offResponse();
	// 	};
	// }, [dispatchChat]);

	const handleSubmit = useCallback(
		(files?: File[], onUnsent?: (shown: boolean) => void): Promise<boolean> => {
			const prompt = trimMessage(unescapeMarkdown(input));
			if (isLoading) {
				const runId = activeRunIdRef.current;
				const agent = getAgentApi();
				if (!prompt || !runId || !agent) {
					stopResponse();
					return Promise.resolve(false);
				}
				const text = formatReplyMessage(prompt, replyTo?.content);
				const held = wokenRunIdRef.current === runId;
				const followUp = { id: crypto.randomUUID(), text, held };
				setInput('');
				setReplyTo(null);
				updateFollowUps([...followUpsRef.current, followUp]);
				if (held) return Promise.resolve(true);
				return agent
					.followUp(runId, followUp)
					.catch(() => false)
					.then((accepted) => {
						if (accepted || !followUpsRef.current.includes(followUp)) return accepted;
						updateFollowUps(followUpsRef.current.filter((item) => item !== followUp));
						setInput((current) => [escapeMarkdown(text), current].filter(Boolean).join('\n\n'));
						return false;
					});
			}
			return sendPrompt(prompt, files, { replyTo: replyTo ?? undefined, onUnsent });
		},
		[input, isLoading, replyTo, sendPrompt, stopResponse, updateFollowUps]
	);

	const readOnly = started?.sessionId === sessionId && Boolean(started.by || started.channel);
	// The chat whose snapshot has been read; until then it is not known whether it shows a chat or a terminal.
	const [opened, setOpened] = useState<string>();
	const resetChat = useCallback((): void => {
		requestIdRef.current += 1;
		resolvedSessionRef.current = undefined;
		requestActiveRef.current = false;
		activeRunIdRef.current = undefined;
		localInteractionRef.current = true;
		setInput('');
		setReplyTo(null);
		setIsLoading(false);
		dispatchChat({ type: 'reset' });
	}, [dispatchChat]);

	const leftRef = useRef<string>(undefined);
	// A bot's chat that is no more was deleted in another window or as an old one: a new chat with the bot takes its place, with what
	// waits in the prompt. Without the bot, which was deleted too, a new chat with the assistant does, without it.
	const leaveGone = useEffectEvent((snapshot: AgentSessionSnapshot): boolean => {
		if (!botId || snapshot.bot || snapshot.messages.length > 0) return false;
		if (leftRef.current === sessionId || openChat.id !== sessionId) return true;
		leftRef.current = sessionId;
		void newBotChat({ id: botId }).then(
			(session) => {
				if (openChat.id !== sessionId) return;
				// The window that deleted the chat has taken its saved draft away.
				draftRef.current.dirty ||= Boolean(draftRef.current.text);
				flushDraft();
				moveDraft(sessionId, session);
				moveDraftAttachments(sessionId, session);
				if (leave) leave({ bot: botId, session });
				else setSessionId(session);
			},
			() => {
				if (openChat.id === sessionId) leave?.();
			}
		);
		return true;
	});

	useEffect(() => {
		let cancelled = false;
		const agent = getAgentApi();
		if (!agent) return;

		resolvedSessionRef.current = undefined;
		requestActiveRef.current = false;
		activeRunIdRef.current = undefined;
		if (failedSessionRef.current !== sessionId) failedSessionRef.current = undefined;
		localInteractionRef.current = failedSessionRef.current === sessionId;
		const again = shownSessionIdRef.current === sessionId;
		const pending: AgentResponseEvent[] = [];
		const collect = (event: AgentResponseEvent): void => void pending.push(event);
		let applyLive: (event: AgentResponseEvent) => void = collect;
		const offResponse = agent.onResponse((event) => applyLive(event));
		window.queueMicrotask(() => {
			if (cancelled) return;
			if (!requestActiveRef.current) setIsLoading(false);
			setHistoryLoading(!again);
			setHistoryError(false);
		});
		(sessionId === DEFAULT_CHAT_SESSION_ID
			? Promise.resolve(undefined)
			: agent.getSessionSnapshot(sessionId)
		)
			.then((snapshot) => {
				if (!snapshot || cancelled || leaveGone(snapshot) || localInteractionRef.current) return;
				unreadRunRef.current = false;
				setStarted({ sessionId, by: snapshot.asking ? undefined : snapshot.delegatedBy, channel: snapshot.channel, harness: snapshot.harness, bot: snapshot.bot });
				const users = snapshot.messages.flatMap((message, index) =>
					message.role === 'user' ? [index] : []
				);
				const runStart = snapshot.activeRun
					? users.at(
							-1 - snapshot.activeRun.events.filter((event) => event.type === 'follow_up').length
						)
					: undefined;
				const active = snapshot.activeRun;
				const replayed = active
					? snapshot.messages.findIndex((message) => message.runId === active.runId)
					: -1;
				shownSessionIdRef.current = sessionId;
				dispatchChat({
					type: 'restore_history',
					...(again ? { again: { running: active?.runId } } : {}),
					history:
						runStart !== undefined && snapshot.messages[runStart].content === active?.message
							? snapshot.messages.slice(0, runStart + 1)
							: replayed < 0
								? snapshot.messages
								: snapshot.messages.slice(0, replayed),
				});
				if (!active) {
					if (followUpsRef.current.some((followUp) => followUp.held)) sendFollowUps();
					else restoreFollowUps();
					return;
				}
				activeRunIdRef.current = active.runId;
				elsewhereRunIdRef.current = undefined;
				stoppedRunIdsRef.current.delete(active.runId);
				wokenRunIdRef.current = active.message === undefined ? active.runId : undefined;
				setIsLoading(true);
				if (active.status === 'queued' && active.message) {
					dispatchChat({
						type: 'submit_user_message',
						userMessageId: `user-${active.runId}`,
						agentMessageId: messageId('agent'),
						content: active.message,
						submittedAtMs: Date.now(),
					});
				}
				for (const event of active.events) {
					dispatchChat({ type: 'apply_response_event', event, receivedAtMs: Date.now() });
				}
				if (sentRunIdsRef.current.has(active.runId)) return;
				applyLive = (event) => {
					if (event.runId !== active.runId || (event.seq ?? -1) <= (active.events.at(-1)?.seq ?? -1) || stoppedRunIdsRef.current.has(active.runId)) return;
					dispatchChat({ type: 'apply_response_event', event, receivedAtMs: Date.now() });
					if (event.type !== 'run_finished' || event.agentId !== HOME_AGENT_ID) return;
					if (activeRunIdRef.current !== active.runId) return;
					activeRunIdRef.current = undefined;
					setIsLoading(false);
					dispatchChat({ type: 'complete_active', response: '', completedAtMs: Date.now() });
					if (event.stopReason === 'error' || event.stopReason === 'cancelled') restoreFollowUps();
					else sendFollowUps();
				};
				pending.forEach((event) => applyLive(event));
			})
			.catch(() => {
				if (cancelled || sessionId === DEFAULT_CHAT_SESSION_ID) return;
				setHistoryError(true);
				if (!localInteractionRef.current) dispatchChat({ type: 'reset' });
			})
			.finally(() => {
				if (applyLive === collect) offResponse();
				pending.length = 0;
				if (!cancelled) {
					setHistoryLoading(false);
					setOpened(sessionId);
				}
			});

		return () => {
			cancelled = true;
			offResponse();
			resolvedSessionRef.current = undefined;
		};
	}, [dispatchChat, restoreFollowUps, sendFollowUps, sessionId, updateFollowUps, historyAttempt]);

	useEffect(
		() =>
			getAgentApi()?.onRunStarted((run) => {
				if (run.sessionId !== sessionId) return;
				unreadRunRef.current = true;
				if (!requestActiveRef.current) retryHistory();
			}),
		[retryHistory, sessionId]
	);

	const botChat = botId !== undefined;
	useEffect(
		() =>
			getAgentApi()?.onSessionsChanged(() => {
				const followed = activeRunIdRef.current;
				if (!botChat && (!followed || sentRunIdsRef.current.has(followed))) return;
				void getAgentApi()
					?.getSessionSnapshot(sessionId)
					.then((snapshot) => {
						if (currentSessionIdRef.current !== sessionId || leaveGone(snapshot)) return;
						const { harness, bot, activeRun } = snapshot;
						setStarted((current) => {
							if (current?.sessionId !== sessionId) return current;
							const next = { ...current, harness, bot };
							return JSON.stringify(next) === JSON.stringify(current) ? current : next;
						});
						const runId = activeRunIdRef.current ?? elsewhereRunIdRef.current;
						if (!runId && activeRun && !sentRunIdsRef.current.has(activeRun.runId)) elsewhereRunIdRef.current = activeRun.runId;
						if (!runId || sentRunIdsRef.current.has(runId) || activeRun?.runId === runId) return;
						elsewhereRunIdRef.current = undefined;
						if (requestActiveRef.current) unreadRunRef.current = true;
						else retryHistory();
					})
					.catch(() => undefined);
			}),
		[botChat, retryHistory, sessionId]
	);

	useEffect(() => {
		let latest = 0;
		const refresh = (event: Event): void => {
			if (!(event instanceof CustomEvent) || event.detail !== sessionId) return;
			const refreshId = (latest += 1);
			const requestId = requestIdRef.current;
			void getAgentApi()
				?.getSessionSnapshot(sessionId)
				.then((snapshot) => {
					if (refreshId !== latest || requestIdRef.current !== requestId) return;
					dispatchChat({ type: 'restore_history', history: snapshot.messages });
				});
		};
		window.addEventListener(APP_EVENTS.sessionCompacted, refresh);
		window.addEventListener(APP_EVENTS.sessionHistoryCleared, refresh);
		return () => {
			latest += 1;
			window.removeEventListener(APP_EVENTS.sessionCompacted, refresh);
			window.removeEventListener(APP_EVENTS.sessionHistoryCleared, refresh);
		};
	}, [dispatchChat, sessionId]);

	useEffect(() => {
		return () => {
			leaveFollowUps();
			for (const run of sentRuns.values()) if (run.giveBack === giveBack) run.giveBack = () => false;
			requestIdRef.current += 1;
			resolvedSessionRef.current = undefined;
			requestActiveRef.current = false;
			activeRunIdRef.current = undefined;
		};
	}, [giveBack, leaveFollowUps]);

	useEffect(() => {
		const newChat = (): void => {
			const id = crypto.randomUUID();
			setOpened(id);
			setSessionId(id);
			switchToTyping();
			window.dispatchEvent(new Event(APP_EVENTS.focusChatInput));
		};
		const focusComposer = (): void => {
			switchToTyping();
			window.dispatchEvent(new Event(APP_EVENTS.focusChatInput));
		};
		const giveText = (event: Event): void => {
			if (readOnly) return;
			event.preventDefault();
			const { text, written } = (event as CustomEvent<{ text: string; written: string }>).detail;
			setInput((current) => revise(current, text, written));
		};
		const askChat = (event: Event): void => {
			const { detail } = event as CustomEvent<string>;
			if (readOnly) {
				const id = crypto.randomUUID();
				saveDraft(id, detail);
				setOpened(id);
				setSessionId(id);
			} else setInput((current) => [current, detail].filter(Boolean).join('\n\n'));
			switchToTyping();
			window.dispatchEvent(new Event(APP_EVENTS.focusChatInput));
		};
		window.addEventListener(APP_EVENTS.newChat, newChat);
		window.addEventListener(APP_EVENTS.focusComposer, focusComposer);
		window.addEventListener(APP_EVENTS.giveText, giveText);
		window.addEventListener(APP_EVENTS.askChat, askChat);
		return () => {
			window.removeEventListener(APP_EVENTS.newChat, newChat);
			window.removeEventListener(APP_EVENTS.focusComposer, focusComposer);
			window.removeEventListener(APP_EVENTS.giveText, giveText);
			window.removeEventListener(APP_EVENTS.askChat, askChat);
		};
	}, [readOnly, setSessionId, switchToTyping]);

	return {
		chatState,
		clearReply,
		continueReply,
		editUserMessage,
		followUps,
		handleSubmit,
		historyError,
		historyLoading,
		input,
		inputRef,
		isLoading,
		// Its chat is still being read, so it shows neither a chat nor a terminal yet.
		opening: sessionId !== DEFAULT_CHAT_SESSION_ID && opened !== sessionId,
		// Whether what the chat is, and so its bot, is known yet.
		known: started?.sessionId === sessionId,
		// A bot chat the user did not start, or a chat of a channel, which is written in from the chat app: shown without a way to write in it.
		readOnly,
		// The coding agent that answers in this chat in place of a model.
		harness: started?.sessionId === sessionId ? started.harness : undefined,
		// The bot the chat belongs to, shown on its replies.
		bot: started?.sessionId === sessionId ? started.bot : undefined,
		regenerate,
		removeFollowUp,
		replyTo,
		replyToMessage,
		resetChat,
		retryHistory,
		setInput,
		stopResponse,
		switchToTyping,
		unloadSkill,
	};
}
