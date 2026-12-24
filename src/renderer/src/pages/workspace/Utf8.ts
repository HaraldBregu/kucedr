export function isUtf8(data: Uint8Array): boolean {
	try {
		new TextDecoder('utf-8', { fatal: true }).decode(data);
		return true;
	} catch {
		return false;
	}
}
