export function addMemoryPrompt(prompt: string, memory: string, at: Date): string {
	const body = memory
		.trim()
		.replace(/^#\s+MEMORY(?:\.md)?[^\n]*(?:\n|$)/i, '')
		.trim();
	if (!body) return prompt;
	return `${prompt}\n\n## Memory\nUse memory as durable background context about the user, preferences, projects, and prior decisions. Apply it only when relevant. Prefer the current user request and live tool results when they conflict with memory.\nMemory as of ${at.toISOString().slice(0, 16).replace('T', ' ')} UTC. This is only part of what is saved, and later facts are not here: when you need one, look it up with the memory tool, which can search them. Each record shows the day it was saved: an old one may no longer be true.\n<memory>\n${body}\n</memory>`;
}
