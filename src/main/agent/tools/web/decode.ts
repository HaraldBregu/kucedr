export function decodeText(bytes: Uint8Array, contentType: string): string {
	const charset =
		/charset=["']?([^;"'\s]+)/i.exec(contentType)?.[1] ??
		(/html/i.test(contentType)
			? /<meta[^>]*charset=["']?([^;"'\s/>]+)/i.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 1024)))?.[1]
			: undefined);
	try {
		return new TextDecoder(charset ?? 'utf-8').decode(bytes);
	} catch {
		return new TextDecoder().decode(bytes);
	}
}
