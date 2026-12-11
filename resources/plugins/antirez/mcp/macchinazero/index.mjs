import { createInterface } from 'node:readline';
import { news } from './news.mjs';

const TOOLS = [
	{
		name: 'news',
		description:
			'Latest news from Macchina Zero (macchinazero.com), newest first. Each entry has title, author, date, link and text.',
		inputSchema: { type: 'object', properties: {} },
	},
];

const send = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

createInterface({ input: process.stdin }).on('line', async (line) => {
	let request;
	try {
		request = JSON.parse(line);
	} catch {
		return send({ id: null, error: { code: -32700, message: 'Parse error' } });
	}
	const { id, method, params } = request;
	if (id === undefined) return;
	if (method === 'initialize') {
		return send({
			id,
			result: {
				protocolVersion: params?.protocolVersion ?? '2025-06-18',
				capabilities: { tools: {} },
				serverInfo: { name: 'macchinazero', version: '1.0.0' },
			},
		});
	}
	if (method === 'ping') return send({ id, result: {} });
	if (method === 'tools/list') return send({ id, result: { tools: TOOLS } });
	if (method === 'tools/call' && params?.name === 'news') {
		try {
			const text = JSON.stringify(await news(), null, 2);
			return send({ id, result: { content: [{ type: 'text', text }] } });
		} catch (error) {
			return send({
				id,
				result: { content: [{ type: 'text', text: String(error?.message ?? error) }], isError: true },
			});
		}
	}
	send({ id, error: { code: -32601, message: `Unknown method or tool: ${method}` } });
});
