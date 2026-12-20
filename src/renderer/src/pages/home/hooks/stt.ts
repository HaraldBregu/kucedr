import type { SttAudioInput } from '@shared/stt_transcription';
import { toBase64 } from '@shared/base64';

export async function fileToSttAudioInput(file: File): Promise<SttAudioInput> {
	return {
		data: toBase64(new Uint8Array(await file.arrayBuffer())),
		encoding: 'base64',
		mimeType: file.type || 'audio/webm',
		fileName: file.name,
		byteLength: file.size,
	};
}
