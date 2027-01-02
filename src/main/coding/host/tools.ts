import type { HostTools } from './protocol';

// Runs one of the app's own tools, in the app, and gives what it answers as text.
// ponytail: while the app is closed nothing answers, and the agent is told so and goes on without.
export async function callTool({ url, token }: HostTools, name: string, input: unknown, signal?: AbortSignal): Promise<string> {
	const response = await fetch(url, {
		method: 'POST',
		headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: input } }),
		signal,
	}).catch((error: unknown) => {
		throw signal?.aborted ? error : new Error('Kucedr is closed, so this tool cannot be used now.', { cause: error });
	});
	const { result, error } = (await response.json()) as {
		result?: { content: { text: string }[]; isError?: boolean };
		error?: { message: string };
	};
	const text = result?.content.map((part) => part.text).join('\n') ?? error?.message ?? '';
	if (!result || result.isError) throw new Error(text);
	return text;
}
