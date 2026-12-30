// A message without the blank space around it. The first of several lines keeps its indentation, which code needs; a command starts with its slash.
export function trimMessage(text: string): string {
	const trimmed = text.trim();
	return trimmed.includes('\n') && !trimmed.startsWith('/') ? text.trimEnd().replace(/^\s*\n/, '') : trimmed;
}
