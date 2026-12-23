import i18next from 'i18next';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { DEFAULT_EFFORT } from '../effort/default';
import { readEffort } from '../effort/read';
import { readPick } from '../pick/read';
import { savePick } from '../pick/save';
import { moveDraft } from '../draft/move';
import { readDraft } from '../draft/read';
import { saveDraft } from '../draft/save';
import { providerModels, providers } from '@/lib/providers';
import { modelEfforts } from '@shared/effort';
import { resolveModelMetadata } from '@shared/metadata';
import { active } from '@/spaces/active';
import { APP_EVENTS } from '@/lib/events';
import { MAIN_AGENT_ID as HOME_AGENT_ID } from '@shared/agent_types';

type WindowWithOptionalAgent = Window & {
	agent?: Window['agent'];
};

const DRAFT_DELAY_MS = 400;

function getAgentApi(): Window['agent'] | undefined {
	return (window as WindowWithOptionalAgent).agent;
}

function messageId(prefix: string): string {
	return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const parkedFollowUps = new Map<
	string,
	{ sessionId: string; workspace: string; followUps: AgentFollowUp[] }
>();

export function useHomeAgent({ setMode }: { readonly setMode: (mode: ChatMode) => void }) {
	const { chatState, dispatchChat } = useHomeAgentContext();
	const { sessionId, setSessionId } = useChatSession();
	const adoptedSessionIdRef = useRef<string | undefined>(undefined);
	const [input, setInput] = useState(() => readDraft(sessionId));
	const draftRef = useRef({ sessionId, text: input, dirty: false });
	const workspaceRef = useRef(active.id);
	const unsentRef = useRef<{ runId: string; sessionId: string } | undefined>(undefined);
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
	const requestIdRef = useRef(0);
	const requestActiveRef = useRef(false);
	const activeRunIdRef = useRef<string | undefined>(undefined);
	const sentRunIdsRef = useRef(new Set<string>());
	const localInteractionRef = useRef(false);
	const failedSessionRef = useRef<string | undefined>(undefined);
	const inputRef = useRef<HTMLTextAreaElement>(null);
	const resolvedSessionRef = useRef<{ requestId: number; sessionId: string } | undefined>(
		undefined
	);
	const currentSessionIdRef = useRef(sessionId);
	const [followUps, setFollowUps] = useState<AgentFollowUp[]>([]);
	const followUpsRef = useRef<AgentFollowUp[]>([]);
	const sendPromptRef = useRef<
		(prompt: string, files?: File[], options?: { preserveInput?: boolean }) => Promise<boolean>
	>(undefined);
	const updateFollowUps = useCallback((next: AgentFollowUp[]): void => {
		followUpsRef.current = next;
		setFollowUps(next);
	}, []);
	const restoreFollowUps = useCallback((): void => {
		const queued = escapeMarkdown(followUpsRef.current.map((followUp) => followUp.text).join('\n\n'));
		if (!queued) return;
		updateFollowUps([]);
		setInput((current) => [queued, current].filter(Boolean).join('\n\n'));
	}, [updateFollowUps]);
	const settleParkedFollowUps = useCallback((runId: string): void => {
		const parked = parkedFollowUps.get(runId);
		if (!parked) return;
		parkedFollowUps.delete(runId);
		const queued = escapeMarkdown(parked.followUps.map((followUp) => followUp.text).join('\n\n'));
		if (!queued) return;
		if (currentSessionIdRef.current === parked.sessionId)
			setInput((current) => [queued, current].filter(Boolean).join('\n\n'));
		else
			saveDraft(
				parked.sessionId,
				[queued, readDraft(parked.sessionId, parked.workspace)].filter(Boolean).join('\n\n'),
				parked.workspace
			);
	}, []);
	const takeFollowUp = useCallback(
		(runId: string, id: string): void => {
			updateFollowUps(followUpsRef.current.filter((followUp) => followUp.id !== id));
			const parked = parkedFollowUps.get(runId);
			if (parked) parked.followUps = parked.followUps.filter((followUp) => followUp.id !== id);
		},
		[updateFollowUps]
	);
	useEffect(() => {
		const runId = activeRunIdRef.current;
		const left = draftRef.current.sessionId;
		if (runId && left !== sessionId && followUpsRef.current.length > 0)
			parkedFollowUps.set(runId, {
				sessionId: left,
				workspace: workspaceRef.current,
				followUps: followUpsRef.current,
			});
		currentSessionIdRef.current = sessionId;
		updateFollowUps([]);
		setReplyTo(null);
		flushDraft();
		workspaceRef.current = active.id;
		if (adoptedSessionIdRef.current !== sessionId) setInput(readDraft(sessionId));
		adoptedSessionIdRef.current = undefined;
	}, [flushDraft, sessionId, updateFollowUps]);
	useEffect(() => {
		draftRef.current = {
			sessionId: resolvedSessionRef.current?.sessionId ?? sessionId,
			text: input,
			dirty: Boolean(input) || unsentRef.current?.sessionId !== sessionId,
		};
		const timer = window.setTimeout(flushDraft, DRAFT_DELAY_MS);
		return () => window.clearTimeout(timer);
	}, [flushDraft, input, sessionId]);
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
		if (runId)
			void getAgentApi()
				?.cancel(runId)
				.catch(() => undefined);
		dispatchChat({ type: 'cancel_active', completedAtMs: Date.now() });
		restoreFollowUps();
	}, [dispatchChat, restoreFollowUps]);

	const sendPrompt = useCallback(
		async (
			prompt: string,
			files: File[] = [],
			sendOptions: {
				preserveInput?: boolean;
				onUnsent?: () => void;
				replyTo?: string;
				replaceMessageId?: string;
				resend?: boolean;
			} = {}
		): Promise<boolean> => {
			const trimmed = expandTaskCommand(prompt.trim());
			if (!trimmed && files.length === 0 && !sendOptions.replaceMessageId) return false;
			const displayContent = formatReplyMessage(trimmed, sendOptions.replyTo);

			const requestId = requestIdRef.current + 1;
			const runId = crypto.randomUUID();
			const workspaceId = active.id;
			requestIdRef.current = requestId;
			requestActiveRef.current = true;
			activeRunIdRef.current = runId;
			sentRunIdsRef.current.add(runId);
			localInteractionRef.current = true;
			const submittedAtMs = Date.now();
			const held = draftRef.current.text;
			const restoreDraft = (): void => {
				if (unsentRef.current?.runId !== runId) return;
				unsentRef.current = undefined;
				if (currentSessionIdRef.current !== sessionId) return;
				setInput((current) => [held, current].filter(Boolean).join('\n\n'));
				sendOptions.onUnsent?.();
			};
			const clearDraft = (): void => {
				if (unsentRef.current?.runId !== runId) return;
				unsentRef.current = undefined;
				if (draftRef.current.sessionId !== sessionId || !draftRef.current.text)
					saveDraft(sessionId, '', workspaceId);
			};

			if (!sendOptions.preserveInput) {
				flushDraft();
				unsentRef.current = { runId, sessionId };
				draftRef.current = { sessionId, text: '', dirty: false };
				setInput('');
				setReplyTo(null);
			}
			setIsLoading(true);
			const agentMessageId = messageId('agent');
			if (sendOptions.replaceMessageId) {
				dispatchChat({
					type: 'resubmit_user_message',
					messageId: sendOptions.replaceMessageId,
					content: displayContent,
					agentMessageId,
					submittedAtMs,
				});
			} else {
				dispatchChat({
					type: 'submit_user_message',
					userMessageId: messageId('user'),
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

			let ran = false;
			try {
				const inputFiles = files.length > 0 ? await filesToAgentInput(files) : [];
				if (requestIdRef.current !== requestId) return false;
				const [defaultProvider, defaultModel] = await Promise.all([
					agent.getProvider?.(),
					agent.getModelId?.(),
				]);
				if (requestIdRef.current !== requestId) return false;
				const pick = readPick(sessionId);
				const chosen = pick ?? (await agent.getSessionModel(sessionId).catch(() => undefined));
				if (requestIdRef.current !== requestId) return false;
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
					...(pick ? { providerId: pick.providerId, model: pick.modelId } : {}),
					...(sendOptions.replyTo ? { replyTo: sendOptions.replyTo } : {}),
					...(sendOptions.replaceMessageId && !sendOptions.resend
						? { reuseLastUserMessage: true }
						: {}),
					...(!sendOptions.preserveInput || sendOptions.resend ? { draft: true } : {}),
					...(inputFiles.length > 0 ? { files: inputFiles } : {}),
				};
				let response = '';
				let resolvedSessionId = sessionId;
				const isCurrentSession = (): boolean =>
					currentSessionIdRef.current === resolvedSessionId ||
					(requestIdRef.current === requestId && currentSessionIdRef.current === sessionId);
				let thinkingSoundPlayed = false;
				let responseSoundPlayed = false;
				const onEvent = (event: AgentResponseEvent): void => {
					if (event.agentId !== HOME_AGENT_ID) return;
					ran = !(event.type === 'run_finished' && event.unsaved);
					if (event.type === 'follow_up') takeFollowUp(runId, event.id);
					if (event.type === 'run_started') {
						clearDraft();
						resolvedSessionId = event.sessionId;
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
					if (activeRunIdRef.current === runId && isCurrentSession()) {
						dispatchChat({ type: 'apply_response_event', event, receivedAtMs: Date.now() });
					}
				};
				playSound('send');
				response = await agent.send(trimmed, runtimeOptions, onEvent);
				if (ran) clearDraft();
				if (activeRunIdRef.current !== runId) return true;
				activeRunIdRef.current = undefined;
				requestActiveRef.current = false;
				if (isCurrentSession()) {
					setIsLoading(false);
					dispatchChat({ type: 'complete_active', response, completedAtMs: Date.now() });
				}
				if (followUpsRef.current.length > 0) {
					const queued = followUpsRef.current.map((followUp) => followUp.text).join('\n\n');
					updateFollowUps([]);
					window.setTimeout(
						() => void sendPromptRef.current?.(queued, [], { preserveInput: true }),
						0
					);
				}
				return true;
			} catch (error) {
				if (activeRunIdRef.current !== runId) return false;
				activeRunIdRef.current = undefined;
				requestActiveRef.current = false;
				restoreFollowUps();
				if (currentSessionIdRef.current === sessionId) {
					setIsLoading(false);
					const message = error instanceof Error ? error.message : i18next.t('chat.errors.request', 'Agent request failed.');
					dispatchChat({
						type: 'error_active',
						errorText: message,
						completedAtMs: Date.now(),
						unsent: !sendOptions.replaceMessageId || sendOptions.resend,
					});
					failedSessionRef.current = resolvedSessionRef.current?.sessionId;
				}
				return false;
			} finally {
				sentRunIdsRef.current.delete(runId);
				restoreDraft();
				if (!ran && (!sendOptions.replaceMessageId || sendOptions.resend))
					dispatchChat({ type: 'mark_unsent', messageId: agentMessageId });
				settleParkedFollowUps(runId);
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
		[
			dispatchChat,
			flushDraft,
			restoreFollowUps,
			sessionId,
			setSessionId,
			settleParkedFollowUps,
			takeFollowUp,
			updateFollowUps,
		]
	);
	useEffect(() => {
		sendPromptRef.current = sendPrompt;
	}, [sendPrompt]);

	const removeFollowUp = useCallback(
		(id: string): void => {
			const runId = activeRunIdRef.current;
			if (!runId) return;
			void getAgentApi()
				?.cancelFollowUp(runId, id)
				.then((removed) => {
					if (removed)
						updateFollowUps(followUpsRef.current.filter((followUp) => followUp.id !== id));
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

	const editUserMessage = useCallback(
		async (messageId: string, userOffsetFromEnd: number, content: string): Promise<boolean> => {
			const agent = getAgentApi();
			if (!agent) return false;
			const index = chatState.messages.findIndex((message) => message.id === messageId);
			const [user, reply] = chatState.messages.slice(index, index + 2);
			if (user?.role === 'user' && reply?.role === 'agent' && reply.unsent) {
				const files = (user.attachments ?? []).flatMap((attachment) => attachment.file ?? []);
				void sendPrompt(content, files, { replaceMessageId: messageId, preserveInput: true, resend: true });
				return true;
			}
			const shown = chatState.messages.filter((message) => message.role === 'user').length;
			const stored = historyToChatMessages(
				(await agent.getSessionSnapshot(sessionId)).messages
			).filter((message) => message.role === 'user').length;
			if (stored !== shown) return false;
			const updated = await agent.editUserMessage(sessionId, userOffsetFromEnd, content);
			if (!updated) return false;
			void sendPrompt(content, [], { replaceMessageId: messageId, preserveInput: true });
			return true;
		},
		[chatState.messages, sendPrompt, sessionId]
	);

	const regenerate = useCallback(
		async (agentMessageId: string): Promise<boolean> => {
			const agent = getAgentApi();
			const index = chatState.messages.findIndex((message) => message.id === agentMessageId);
			const user = chatState.messages.slice(0, index).findLast((message) => message.role === 'user');
			if (!agent || user?.role !== 'user') return false;
			const users = chatState.messages.filter((message) => message.role === 'user');
			const userOffsetFromEnd = users.length - 1 - users.indexOf(user);
			const stored = historyToChatMessages(
				(await agent.getSessionSnapshot(sessionId)).messages
			).filter((message) => message.role === 'user').length;
			const resend = stored === users.length - 1 && userOffsetFromEnd === 0;
			if (!resend && stored !== users.length) return false;
			if (!resend && !(await agent.editUserMessage(sessionId, userOffsetFromEnd))) return false;
			return sendPrompt(
				user.content,
				resend ? (user.attachments ?? []).flatMap((attachment) => attachment.file ?? []) : [],
				{ replaceMessageId: user.id, preserveInput: true, resend }
			);
		},
		[chatState.messages, sendPrompt, sessionId]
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
		(files?: File[], onUnsent?: () => void): Promise<boolean> => {
			const prompt = unescapeMarkdown(input).trim();
			if (isLoading) {
				const runId = activeRunIdRef.current;
				const agent = getAgentApi();
				if (!prompt || !runId || !agent) {
					stopResponse();
					return Promise.resolve(false);
				}
				const text = formatReplyMessage(prompt, replyTo?.content);
				const followUp = { id: crypto.randomUUID(), text };
				setInput('');
				setReplyTo(null);
				updateFollowUps([...followUpsRef.current, followUp]);
				return agent
					.followUp(runId, followUp)
					.catch(() => false)
					.then((accepted) => {
						if (accepted || !followUpsRef.current.includes(followUp)) return accepted;
						updateFollowUps(followUpsRef.current.filter((item) => item !== followUp));
						setInput((current) => current || escapeMarkdown(text));
						return false;
					});
			}
			return sendPrompt(prompt, files, {
				replyTo: replyTo?.content,
				onUnsent: () => {
					setReplyTo((current) => current ?? replyTo);
					onUnsent?.();
				},
			});
		},
		[input, isLoading, replyTo, sendPrompt, stopResponse, updateFollowUps]
	);

	const [started, setStarted] = useState<{ sessionId: string; by?: string; harness?: AgentSessionSnapshot['harness']; bot?: AgentSessionSnapshot['bot'] }>();
	const readOnly = started?.sessionId === sessionId && Boolean(started.by);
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

	useEffect(() => {
		let cancelled = false;
		const agent = getAgentApi();
		if (!agent) return;

		resolvedSessionRef.current = undefined;
		requestActiveRef.current = false;
		activeRunIdRef.current = undefined;
		if (failedSessionRef.current !== sessionId) failedSessionRef.current = undefined;
		localInteractionRef.current = failedSessionRef.current === sessionId;
		const pending: AgentResponseEvent[] = [];
		const collect = (event: AgentResponseEvent): void => void pending.push(event);
		let applyLive: (event: AgentResponseEvent) => void = collect;
		const offResponse = agent.onResponse((event) => applyLive(event));
		window.queueMicrotask(() => {
			if (cancelled) return;
			if (!requestActiveRef.current) setIsLoading(false);
			setHistoryLoading(true);
			setHistoryError(false);
		});
		(sessionId === DEFAULT_CHAT_SESSION_ID
			? Promise.resolve(undefined)
			: agent.getSessionSnapshot(sessionId)
		)
			.then((snapshot) => {
				if (!snapshot || cancelled || localInteractionRef.current) return;
				setStarted({ sessionId, by: snapshot.asking ? undefined : snapshot.delegatedBy, harness: snapshot.harness, bot: snapshot.bot });
				const users = snapshot.messages.flatMap((message, index) =>
					message.role === 'user' ? [index] : []
				);
				const runStart = snapshot.activeRun
					? users.at(
							-1 - snapshot.activeRun.events.filter((event) => event.type === 'follow_up').length
						)
					: undefined;
				dispatchChat({
					type: 'restore_history',
					history:
						runStart !== undefined &&
						snapshot.messages[runStart].content === snapshot.activeRun?.message
							? snapshot.messages.slice(0, runStart + 1)
							: snapshot.messages,
				});
				const active = snapshot.activeRun;
				if (!active) return;
				activeRunIdRef.current = active.runId;
				setIsLoading(true);
				const parked = parkedFollowUps.get(active.runId);
				if (parked) {
					parkedFollowUps.delete(active.runId);
					updateFollowUps(parked.followUps);
				}
				if (active.status === 'queued' && active.message) {
					dispatchChat({
						type: 'submit_user_message',
						userMessageId: messageId('user'),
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
					if (event.runId !== active.runId || (event.seq ?? -1) < active.events.length) return;
					if (activeRunIdRef.current !== active.runId) return;
					dispatchChat({ type: 'apply_response_event', event, receivedAtMs: Date.now() });
					if (event.type !== 'run_finished' || event.agentId !== HOME_AGENT_ID) return;
					activeRunIdRef.current = undefined;
					setIsLoading(false);
					dispatchChat({ type: 'complete_active', response: '', completedAtMs: Date.now() });
					restoreFollowUps();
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
	}, [dispatchChat, sessionId, updateFollowUps, restoreFollowUps, historyAttempt]);
	useEffect(
		() =>
			getAgentApi()?.onResponse((event) => {
				if (event.agentId !== HOME_AGENT_ID) return;
				if (event.type === 'follow_up') takeFollowUp(event.runId, event.id);
				if (event.type === 'run_finished') settleParkedFollowUps(event.runId);
			}),
		[settleParkedFollowUps, takeFollowUp]
	);

	const retryHistory = useCallback(() => setHistoryAttempt((attempt) => attempt + 1), []);
	useEffect(
		() =>
			getAgentApi()?.onRunStarted((run) => {
				if (run.sessionId === sessionId && !requestActiveRef.current) retryHistory();
			}),
		[retryHistory, sessionId]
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
			const runId = activeRunIdRef.current;
			if (runId && followUpsRef.current.length > 0)
				parkedFollowUps.set(runId, {
					sessionId: currentSessionIdRef.current,
					workspace: workspaceRef.current,
					followUps: followUpsRef.current,
				});
			activeRunIdRef.current = undefined;
			currentSessionIdRef.current = '';
			requestIdRef.current += 1;
			resolvedSessionRef.current = undefined;
			requestActiveRef.current = false;
		};
	}, []);

	useEffect(() => {
		const newChat = (): void => {
			const id = crypto.randomUUID();
			setOpened(id);
			setSessionId(id);
			switchToTyping();
			window.dispatchEvent(new Event(APP_EVENTS.focusChatInput));
		};
		const focusComposer = (): void => switchToTyping();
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
		window.addEventListener(APP_EVENTS.askChat, askChat);
		return () => {
			window.removeEventListener(APP_EVENTS.newChat, newChat);
			window.removeEventListener(APP_EVENTS.focusComposer, focusComposer);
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
		// A bot chat the user did not start: its background work, shown without a way to write in it.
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
