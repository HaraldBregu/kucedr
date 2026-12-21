import type { Message } from '../types';

// A message with files keeps them: only its own text is replaced.
export function replaceUserText(content: Message['content'], text: string): Message['content'] {
	if (typeof content === 'string') return text;
	const own = (block: (typeof content)[number]): boolean => block.type === 'text' && !block.internal;
	if (!content.some(own)) return [{ type: 'text', text }, ...content];
	let replaced = false;
	return content.flatMap((block) => {
		if (!own(block)) return [block];
		if (replaced) return [];
		replaced = true;
		return [{ type: 'text' as const, text }];
	});
}
