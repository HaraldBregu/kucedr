import type { HomeChatMessage } from '../context/state';

// The addresses a web search of this chat found or a page fetch already loaded, one per line. Only these are loaded
// unasked as written: any other address in a reply could be made up to carry something out of the chat.
export function searched(messages: readonly HomeChatMessage[]): string {
	const urls = new Set<string>();
	for (const message of messages) {
		if (message.role !== 'agent') continue;
		for (const tool of message.tools) {
			if (tool.state !== 'output-available' || (tool.type !== 'search_web' && tool.type !== 'fetch_web_page')) continue;
			let result: unknown = tool.output ?? tool.outputText;
			if (typeof result === 'string')
				try {
					result = JSON.parse(result.slice(result.indexOf('{'), result.lastIndexOf('}') + 1));
				} catch {
					continue;
				}
			const { url, finalUrl, results } = (result ?? {}) as { url?: unknown; finalUrl?: unknown; results?: unknown };
			const found = tool.type === 'search_web' ? (Array.isArray(results) ? results.map((entry: { url?: unknown } | null) => entry?.url) : []) : [url, finalUrl];
			for (const address of found) if (typeof address === 'string' && /^https?:\/\/\S+$/i.test(address)) urls.add(address);
		}
	}
	return [...urls].join('\n');
}
