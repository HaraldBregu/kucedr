import type { AgentInputFile } from '@/lib/compat';
import { attachmentPath } from '../attachments/path';
import { toBase64 } from '@shared/base64';

export async function filesToAgentInput(files: File[]): Promise<AgentInputFile[]> {
	return Promise.all(
		files.map(async (file) => {
			return {
				name: file.name,
				mimeType: file.type || 'application/octet-stream',
				data: toBase64(new Uint8Array(await file.arrayBuffer())),
				...(attachmentPath(file) ? { path: attachmentPath(file) } : {}),
			};
		})
	);
}
