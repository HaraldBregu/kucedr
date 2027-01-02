const LINES = 200;

// What a terminal shows, as text: its output drawn by the terminal the windows use, with the latest of what scrolled away.
export async function screenText(output: string, cols: number, rows: number): Promise<string> {
	// A CommonJS module, whose exports Node gives as its default.
	const { default: xterm } = (await import('@xterm/xterm')) as unknown as { default: typeof import('@xterm/xterm') };
	const terminal = new xterm.Terminal({ cols, rows, scrollback: LINES, allowProposedApi: true });
	await new Promise<void>((resolve) => terminal.write(output, resolve));
	const { active } = terminal.buffer;
	const text = Array.from({ length: active.length }, (_, index) => active.getLine(index)?.translateToString(true) ?? '').join('\n');
	terminal.dispose();
	return text.trim();
}
