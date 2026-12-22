export function addMemoryPrompt(prompt: string, memory: string): string {
	const body = memory
		.trim()
		.replace(/^#\s+MEMORY(?:\.md)?[^\n]*(?:\n|$)/i, '')
		.trim();
	if (!body) return prompt;
	return `${prompt}\n\n## Memory\nUse memory as durable background context about the user, preferences, projects, and prior decisions. Apply it only when relevant. Prefer the current user request and live tool results when they conflict with memory.\n<memory>\n${body}\n</memory>`;
}
