import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { seal } from '../../vault/seal';
import { unseal } from '../../vault/unseal';
import type { Message } from '../types';
import { sessionPath } from './session_session_path';
import type { SessionState } from './session_types';

const stored = new WeakMap<object, { directory: string; id: string; bytes: number }>();

export function externalizeAttachments(messages: Message[], state: SessionState): Message[] {
	return messages.map((message) => ({
		...message,
		content:
			typeof message.content === 'string'
				? message.content
				: message.content.map((block) => {
						if (
							(block.type !== 'image' && block.type !== 'document' && block.type !== 'file') ||
							typeof block.base64 !== 'string'
						)
							return block;
						const { base64: _base64, ...metadata } = block;
						const directory = sessionPath(state.sessionsPath, state.folderName, 'attachments');
						const known = stored.get(block);
						if (known?.directory === directory) {
							return { ...metadata, attachment: { id: known.id, bytes: known.bytes } };
						}
						const bytes = Buffer.from(block.base64, 'base64');
						const id = createHash('sha256').update(bytes).digest('hex');
						const filePath = sessionPath(
							state.sessionsPath,
							state.folderName,
							'attachments',
							`${id}.blob`
						);
						mkdirSync(directory, { recursive: true });
						if (existsSync(filePath)) {
							const current = unseal(readFileSync(filePath));
							if (current.length !== bytes.length || !current.equals(bytes)) {
								throw new Error(`Attachment blob checksum mismatch: ${id}`);
							}
						} else {
							const temporaryPath = sessionPath(
								state.sessionsPath,
								state.folderName,
								'attachments',
								`.${id}.${process.pid}.${Date.now()}.tmp`
							);
							try {
								writeFileSync(temporaryPath, seal(bytes), { flag: 'wx' });
								renameSync(temporaryPath, filePath);
							} finally {
								if (existsSync(temporaryPath)) rmSync(temporaryPath, { force: true });
							}
						}
						stored.set(block, { directory, id, bytes: bytes.length });
						return {
							...metadata,
							attachment: { id, bytes: bytes.length },
						};
					}),
	}));
}
