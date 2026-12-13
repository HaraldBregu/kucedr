import { createInterface } from 'node:readline';
import { FEEDS, feed } from './feed.mjs';

const TOOLS = [
	{
		name: 'feed',
		description:
			'Read a Hacker News feed, newest first. Each entry has title, author, date, link, discussion (the Hacker News page) and text (points and comment count for posts, the comment itself for comments).',
		inputSchema: {
			type: 'object',
			properties: {
				feed: {
					type: 'string',
					enum: FEEDS,
					description:
						'frontpage (default), newest and newcomments are the firehose. ask, show, polls and launches are self-posts. classic, best, invited, pool and active are alternative homepages. bestcomments are highly voted comments. jobs are YC startup job posts; whoishiring, whoishiring/jobs, whoishiring/hired and whoishiring/freelance are comments from the monthly hiring threads. submitted, threads, user and favorites need id set to a username. replies needs id set to a username or a comment id. item needs id set to a thread id and returns its comments.',
				},
				q: {
					type: 'string',
					description: 'Keyword search. Join several keywords with " OR ", for example "git OR linux".',
				},
				id: {
					type: 'string',
					description: 'Username, comment id or thread id, for the feeds that need one.',
				},
				author: { type: 'string', description: 'With feed item: only comments by this username.' },
				points: {
					type: 'integer',
					description: 'Only entries with more than this many points. Does not work on newcomments.',
				},
				comments: { type: 'integer', description: 'Only entries with more than this many comments.' },
				count: { type: 'integer', minimum: 1, maximum: 100, description: 'Number of entries. Default 20.' },
				search_attrs: {
					type: 'string',
					enum: ['title', 'url', 'title,url', 'default'],
					description: 'What q searches. Title only unless set; default searches every indexed field.',
				},
			},
		},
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
				serverInfo: { name: 'hackernews', version: '1.0.0' },
			},
		});
	}
	if (method === 'ping') return send({ id, result: {} });
	if (method === 'tools/list') return send({ id, result: { tools: TOOLS } });
	if (method === 'tools/call' && params?.name === 'feed') {
		try {
			const text = JSON.stringify(await feed(params.arguments), null, 2);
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
