import i18next from 'i18next';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AgentPromptInputCapabilities } from '@shared/agent_types';
import { attachmentLimitError } from '@shared/attachment_limit';
import type { LibraryFile } from '@shared/library_types';
import { workspaceFileType } from '@shared/workspace';
import { active as activeWorkspace } from '@/spaces/active';
import { accepts } from '../attachments/accepts';
import { appendDraftAttachments } from '../attachments/append';
import { keepAttachment } from '../attachments/keep';
import { largeAttachmentError } from '../attachments/large';
import { draftMoves } from '../attachments/move';
import { movedDraft } from '../attachments/moved';
import { attachmentPath } from '../attachments/path';
import { readDraftAttachments } from '../attachments/read';
import { saveDraftAttachments } from '../attachments/save';
import type { PromptAttachment } from '../attachments/types';
import type { useHomeAgent } from './useHomeAgent';

function attachmentId(): string {
	if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
	return `attachment-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function filesToAttachments(files: File[]): PromptAttachment[] {
	return files.map((file) => ({
		id: attachmentId(),
		kind: 'file',
		file,
		path: attachmentPath(file) || undefined,
	}));
}

// Gives files back to the prompt on show: the one that sent them is gone after a visit to another page.
let giveFiles: ((sessionId: string, files: readonly PromptAttachment[]) => void) | undefined;

// The files attached to a chat's prompt: kept with its draft, checked against what the model takes, and sent with the message.
export function useAttachments({
	sessionId,
	harnessId,
	model,
}: {
	readonly sessionId: string;
	// The coding agent that answers in this chat, if one does.
	readonly harnessId?: string;
	readonly model?: { readonly providerId: string; readonly modelId: string };
}) {
	const [attachments, setAttachments] = useState<PromptAttachment[]>([]);
	const [capabilities, setCapabilities] = useState<AgentPromptInputCapabilities | null>();
	const filesAccept =
		capabilities === undefined ? undefined : capabilities?.rules.length ? capabilities.accept : '';
	useEffect(() => {
		let active = true;
		void window.agent
			.getPromptInputCapabilities(
				harnessId
					? { harness: harnessId }
					: model?.providerId && model.modelId
						? { providerId: model.providerId, modelId: model.modelId }
						: undefined
			)
			.then((result) => {
				if (active) setCapabilities(result);
			})
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [harnessId, model?.providerId, model?.modelId]);
	const [attachmentsSessionId, setAttachmentsSessionId] = useState<string | null>(null);
	const sessionRef = useRef(sessionId);
	const moves = draftMoves.length;
	useEffect(() => {
		let active = true;
		sessionRef.current = sessionId;
		setAttachments([]);
		setAttachmentsSessionId(null);
		void Promise.all(
			readDraftAttachments(sessionId).map(async (entry): Promise<PromptAttachment | null> => {
				try {
					const bytes = await window.agent.readPromptFile(entry.path);
					const file = new File([new Uint8Array(bytes)], entry.name, { type: entry.mimeType });
					attachmentPath(file, entry.path);
					return { id: attachmentId(), kind: 'file', file, path: entry.path };
				} catch {
					return null;
				}
			})
		).then((restored) => {
			if (!active) return;
			setAttachments((current) => [
				...restored.filter((item): item is PromptAttachment => item !== null),
				...current,
			]);
			setAttachmentsSessionId(sessionId);
		});
		return () => {
			active = false;
		};
	}, [sessionId]);
	useEffect(() => {
		if (attachmentsSessionId === sessionId) saveDraftAttachments(sessionId, attachments);
	}, [attachments, attachmentsSessionId, sessionId]);
	useEffect(() => {
		giveFiles = (id, files) => {
			if (sessionRef.current === id) setAttachments((current) => [...files, ...current]);
		};
	}, []);
	const [attachmentError, setAttachmentError] = useState<string | null>(null);

	const removeAttachment = useCallback((id: string): void => {
		setAttachmentError(null);
		setAttachments((current) =>
			current.filter((attachment) => {
				if (attachment.id !== id) return true;
				if (attachment.url) {
					URL.revokeObjectURL(attachment.url);
				}
				if (attachment.path) void window.agent.dropPromptFile(attachment.path).catch(() => undefined);
				return false;
			})
		);
	}, []);

	const clearAttachments = useCallback((): void => {
		setAttachments((current) => {
			for (const attachment of current) {
				if (attachment.url) URL.revokeObjectURL(attachment.url);
			}
			return [];
		});
	}, []);

	const addFiles = useCallback(
		(files: File[]): void => {
			const accepted = files.filter((file) => accepts(file.name, filesAccept));
			const rejected = files.filter((file) => !accepts(file.name, filesAccept));
			const limitError =
				attachmentLimitError(
					[...attachments.map((attachment) => attachment.file), ...accepted],
					capabilities?.rules ?? [],
					(key, values) => i18next.t(`mainProcess.${key}`, values ?? {})
				) ?? largeAttachmentError(accepted, capabilities?.rules ?? []);
			if (sessionRef.current === movedDraft(sessionId, moves))
				setAttachmentError(
					[
						rejected.length > 0
							? i18next.t('attachments.unsupported', {
									names: rejected.map((file) => file.name).join(', '),
									defaultValue: "{{names}} can't be attached to this model.",
								})
							: undefined,
						limitError,
					]
						.filter(Boolean)
						.join(' ') || null
				);
			if (limitError) return;
			void Promise.allSettled(accepted.map((file) => keepAttachment(file, sessionId))).then(() => {
				const added = filesToAttachments(accepted);
				const draft = movedDraft(sessionId, moves);
				appendDraftAttachments(draft, added);
				if (sessionRef.current === draft) setAttachments((current) => [...current, ...added]);
			});
		},
		[attachments, capabilities, sessionId, filesAccept, moves]
	);

	const addLibraryFiles = useCallback(
		async (files: LibraryFile[]): Promise<void> => {
			try {
				// ponytail: reads every selected Library file before filtering; filter by name first if huge unsupported files get attached
				addFiles(
					await Promise.all(
						files.map(async (entry) => {
							const bytes = await window.agent.readPromptFile(entry.path);
							const file = new File([new Uint8Array(bytes)], entry.name, {
								type: workspaceFileType(entry.name).mimeType ?? '',
							});
							attachmentPath(file, entry.path);
							return file;
						})
					)
				);
			} catch {
				if (sessionRef.current === movedDraft(sessionId, moves))
					setAttachmentError(i18next.t('attachments.libraryFailed', 'Could not attach Library files. Please try again.'));
			}
		},
		[addFiles, sessionId, moves]
	);

	const send = async (agent: Pick<ReturnType<typeof useHomeAgent>, 'isLoading' | 'input' | 'handleSubmit'>, onSent?: () => void): Promise<void> => {
		if (agent.isLoading) {
			if (agent.input.trim().length > 0 && attachments.length > 0) {
				setAttachmentError(i18next.t('attachments.waitForReply', 'Wait for the reply to finish to send files.'));
				return;
			}
			await agent.handleSubmit();
			return;
		}
		const unsupported = attachments.filter((attachment) => !accepts(attachment.file.name, filesAccept));
		const limitError =
			attachmentLimitError(
				attachments.map((attachment) => attachment.file),
				capabilities?.rules ?? [],
				(key, values) => i18next.t(`mainProcess.${key}`, values ?? {})
			) ?? largeAttachmentError(
				attachments.map((attachment) => attachment.file),
				capabilities?.rules ?? []
			);
		if (unsupported.length > 0 || limitError) {
			setAttachmentError(
				unsupported.length > 0
					? i18next.t('attachments.unsendable', {
							names: unsupported.map((attachment) => attachment.file.name).join(', '),
							defaultValue: "{{names}} can't be sent to this model. Remove it to send.",
						})
					: (limitError ?? null)
			);
			return;
		}
		const submitted = attachments;
		const submittedFiles = attachments.map((attachment) => attachment.file);
		const workspace = activeWorkspace.id;
		setAttachmentError(null);
		onSent?.();
		saveDraftAttachments(sessionId, []);
		clearAttachments();
		await agent.handleSubmit(submittedFiles, (shown) => {
			appendDraftAttachments(sessionId, submitted, workspace);
			if (shown) giveFiles?.(sessionId, submitted);
		});
	};

	return { attachments, error: attachmentError, setError: setAttachmentError, accept: filesAccept, add: addFiles, addLibrary: addLibraryFiles, remove: removeAttachment, send };
}
