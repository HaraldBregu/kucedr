import { attachmentPath } from './path';

export async function keepAttachment(file: File, sessionId: string): Promise<void> {
	if (attachmentPath(file)) return;
	attachmentPath(
		file,
		await window.agent.savePromptFile(file.name, new Uint8Array(await file.arrayBuffer()), sessionId)
	);
}
