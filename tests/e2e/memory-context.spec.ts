import { expect, test } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { closeApp } from './close';
import { launchMain } from './helpers';

test('a new chat includes durable memory and recalls a matching summary on demand', async () => {
	const requests: string[] = [];
	const calls = [
		undefined,
		{ name: 'tool_search', arguments: JSON.stringify({ query: 'memory' }) },
		{ name: 'memory', arguments: JSON.stringify({ action: 'search', query: 'heliotrope' }) },
	];
	const server = createServer(async (request, response) => {
		if (request.url === '/v1/models') {
			response.setHeader('content-type', 'application/json');
			response.end(JSON.stringify({ data: [{ id: 'memory-test' }] }));
			return;
		}
		let body = '';
		for await (const chunk of request) body += chunk.toString();
		requests.push(body);
		response.setHeader('content-type', 'text/event-stream');
		const call = calls[requests.length - 1];
		const reply = call
			? { tool_calls: [{ index: 0, id: 'call-' + requests.length, type: 'function', function: call }] }
			: { content: 'Fixture reply ' + requests.length };
		response.write('data: ' + JSON.stringify({
			choices: [{ index: 0, delta: { role: 'assistant', ...reply }, finish_reason: null }],
		}) + '\n\n');
		response.write('data: ' + JSON.stringify({
			choices: [{ index: 0, delta: {}, finish_reason: call ? 'tool_calls' : 'stop' }],
		}) + '\n\n');
		response.end('data: [DONE]\n\n');
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const address = server.address();
	if (!address || typeof address === 'string') throw new Error('Local test server unavailable');
	const { app, page, userDataDir } = await launchMain({
		baseUrl: 'http://127.0.0.1:' + address.port + '/v1',
		modelId: 'memory-test',
	});
	try {
		const durable = 'Permanent fixture preference';
		const detail = 'archived greenhouse detail';
		const unrelated = 'unrelated archive detail';
		const directory = path.join(userDataDir, 'memory');
		await mkdir(directory, { recursive: true });
		await writeFile(path.join(directory, 'MEMORY.md'), [
			'## Preferences', '- ' + durable, '## Summaries',
			'- Heliotrope ' + detail, '- Aubergine ' + unrelated,
		].join('\n'));
		await expect(page).toHaveURL(/#\/?home$/);
		const editor = page.locator('[data-slot="home-composer-shell"] [role="textbox"]');
		await editor.fill('Say hello.');
		await editor.press('Enter');
		await expect(page.getByText('Fixture reply 1', { exact: true })).toBeVisible();
		expect(requests[0]).toContain(durable);
		expect(requests[0]).not.toContain(detail);
		expect(requests[0]).not.toContain(unrelated);
		await expect(page.getByRole('button', { name: 'Stop generation' })).toHaveCount(0);
		await editor.fill('Tell me about heliotrope.');
		await editor.press('Enter');
		await expect(page.getByText('Fixture reply 4', { exact: true })).toBeVisible();
		expect(requests[1]).not.toContain(detail);
		expect(requests[3]).toContain(detail);
		expect(requests[3]).not.toContain(unrelated);
	} finally {
		await closeApp(app, userDataDir);
		await new Promise<void>((resolve) => server.close(() => resolve()));
	}
});
