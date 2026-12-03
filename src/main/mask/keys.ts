const MARKER = /-----(BEGIN|END) ([A-Z ]*PRIVATE KEY(?: BLOCK)?)-----/g;
const AFTER = /(?:(?:\s|\\[nr])+[A-Za-z0-9+/=]{20,})+/y;
const BEFORE =
	/(?<=((?:(?<!\\)[A-Za-z0-9+/=]{20,}(?:\s|\\[nr])+)+(?:(?<!\\)[A-Za-z0-9+/=]{1,19}(?:\s|\\[nr])+)?))/y;

export function keys(text: string): string[] {
	const found: string[] = [];
	let open: RegExpExecArray | undefined;
	const cut = (marker: RegExpExecArray): void => {
		AFTER.lastIndex = marker.index + marker[0].length;
		const lines = AFTER.exec(text);
		if (lines) found.push(marker[0] + lines[0]);
	};
	for (const marker of text.matchAll(MARKER)) {
		if (marker[1] === 'END' && open?.[2] === marker[2])
			found.push(text.slice(open.index, marker.index + marker[0].length));
		else {
			if (open) cut(open);
			if (marker[1] === 'END') {
				BEFORE.lastIndex = marker.index;
				const lines = BEFORE.exec(text);
				if (lines) found.push(lines[1] + marker[0]);
			}
		}
		open = marker[1] === 'BEGIN' ? marker : undefined;
	}
	if (open) cut(open);
	return found;
}
