export async function blobToBase64(
	blob: Blob,
	fallbackMimeType: string
): Promise<{ base64: string; mimeType: string }> {
	return {
		base64: Buffer.from(await blob.arrayBuffer()).toString('base64'),
		mimeType: blob.type.split(';')[0] || fallbackMimeType,
	};
}
