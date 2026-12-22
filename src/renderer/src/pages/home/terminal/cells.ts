import type { IBuffer, IBufferCellPosition } from '@xterm/xterm';

// The text of the line a row belongs to, all the rows it wraps over, and where in the terminal each of its characters is, as
// links take it: columns and rows from 1.
export function cells(buffer: IBuffer, row: number): { readonly text: string; readonly places: readonly IBufferCellPosition[] } {
	let from = row;
	while (from > 0 && buffer.getLine(from)?.isWrapped) from--;
	let text = '';
	const places: IBufferCellPosition[] = [];
	for (let at = from; at === from || buffer.getLine(at)?.isWrapped; at++) {
		const line = buffer.getLine(at);
		for (let x = 0; x < (line?.length ?? 0); x++) {
			const cell = line?.getCell(x);
			if (!cell?.getWidth()) continue;
			const part = cell.getChars() || ' ';
			text += part;
			for (let unit = 0; unit < part.length; unit++) places.push({ x: x + 1, y: at + 1 });
		}
	}
	return { text, places };
}
