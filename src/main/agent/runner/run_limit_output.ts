const MARKER = '\n[tool output truncated]\n';

export function limitToolOutput(output: unknown, maxBytes: number): unknown {
	let text: string;
	if (typeof output === 'string') text = output;
	else {
		try {
			text = JSON.stringify(output) ?? String(output);
		} catch {
			text = String(output);
		}
	}
	if (Buffer.byteLength(text, 'utf8') <= maxBytes) return output;
	const keep = Math.max(0, maxBytes - Buffer.byteLength(MARKER, 'utf8'));
	const bytes = Buffer.from(text);
	const head = bytes.subarray(0, Math.floor(keep / 2)).toString('utf8').replace(/\ufffd$/, '');
	const tail = bytes.subarray(bytes.length - Math.ceil(keep / 2)).toString('utf8').replace(/^\ufffd{1,3}/, '');
	return `${head}${MARKER}${tail}`;
}
