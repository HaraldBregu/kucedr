export function appendMemory(markdown: string, fact: string, section = 'Facts'): string {
	const lines = markdown.trimEnd().split('\n');
	const heading = new RegExp(`^#{1,6}\\s+${section.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
	const start = lines.findIndex((line) => heading.test(line));
	if (start < 0)
		return `${markdown.trimEnd()}${markdown.trim() ? '\n\n' : ''}## ${section}\n- ${fact}\n`;
	let end = lines.findIndex((line, index) => index > start && /^#{1,6}\s/.test(line));
	if (end < 0) end = lines.length;
	while (end > start + 1 && !lines[end - 1].trim()) end -= 1;
	lines.splice(end, 0, `- ${fact}`);
	return `${lines.join('\n')}\n`;
}
