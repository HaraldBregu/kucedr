import { useCallback, useEffect, useState } from 'react';
import type { AgentPromptInputCapabilities } from '@shared/agent_types';
import { attachmentLimitError } from '@shared/attachment_limit';
import type { LibraryFile } from '@shared/library_types';
import { workspaceFileType } from '@shared/workspace';
import { accepts } from '../attachments/accepts';
import { keepAttachment } from '../attachments/keep';
import { largeAttachmentError } from '../attachments/large';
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
	useEffect(() => {
		let active = true;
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
					capabilities?.rules ?? []
				) ?? largeAttachmentError(accepted, capabilities?.rules ?? []);
			setAttachmentError(
				[
					rejected.length > 0
						? `${rejected.map((file) => file.name).join(', ')} can't be attached to this model.`
						: undefined,
					limitError,
				]
					.filter(Boolean)
					.join(' ') || null
			);
			if (limitError) return;
			void Promise.allSettled(accepted.map((file) => keepAttachment(file, sessionId))).then(() =>
				setAttachments((current) => [...current, ...filesToAttachments(accepted)])
			);
		},
		[attachments, capabilities, sessionId, filesAccept]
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
				setAttachmentError('Could not attach Library files. Please try again.');
			}
		},
		[addFiles]
	);

	const send = async (agent: Pick<ReturnType<typeof useHomeAgent>, 'isLoading' | 'input' | 'handleSubmit'>, onSent?: () => void): Promise<void> => {
		if (agent.isLoading) {
			if (agent.input.trim().length > 0 && attachments.length > 0) {
				setAttachmentError('Wait for the reply to finish to send files.');
				return;
			}
			await agent.handleSubmit();
			return;
		}
		const unsupported = attachments.filter((attachment) => !accepts(attachment.file.name, filesAccept));
		const limitError =
			attachmentLimitError(
				attachments.map((attachment) => attachment.file),
				capabilities?.rules ?? []
			) ?? largeAttachmentError(
				attachments.map((attachment) => attachment.file),
				capabilities?.rules ?? []
			);
		if (unsupported.length > 0 || limitError) {
			setAttachmentError(
				unsupported.length > 0
					? `${unsupported.map((attachment) => attachment.file.name).join(', ')} can't be sent to this model. Remove it to send.`
					: (limitError ?? null)
			);
			return;
		}
		const submitted = attachments;
		const submittedFiles = attachments.map((attachment) => attachment.file);
		setAttachmentError(null);
		onSent?.();
		saveDraftAttachments(sessionId, []);
		clearAttachments();
		await agent.handleSubmit(submittedFiles, () =>
			setAttachments((current) => [...submitted, ...current])
		);
	};

	return { attachments, error: attachmentError, setError: setAttachmentError, accept: filesAccept, add: addFiles, addLibrary: addLibraryFiles, remove: removeAttachment, send };
}
