import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { closeApp } from './close';
import { launchMain } from './helpers';

const requests: string[] = [];
let server: Server;
let baseUrl: string;

test.beforeAll(async () => {
	server = createServer((request, response) => {
		if (request.url !== '/v1/chat/completions') {
			response.setHeader('content-type', 'application/json');
			response.end(JSON.stringify({ data: [{ id: 'test-model' }] }));
			return;
		}
		let body = '';
		request.on('data', (chunk) => (body += chunk));
		request.on('end', () => {
			requests.push(body);
			const message = { role: 'assistant', content: 'The report is ready.' };
			if (JSON.parse(body).stream) {
				response.setHeader('content-type', 'text/event-stream');
				response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: message, finish_reason: 'stop' }] })}\n\n`);
				response.end('data: [DONE]\n\n');
			} else {
				response.setHeader('content-type', 'application/json');
				response.end(JSON.stringify({ choices: [{ index: 0, message, finish_reason: 'stop' }] }));
			}
		});
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});

test.beforeEach(() => {
	requests.length = 0;
});

test.afterAll(() => {
	server.close();
});

test('a bot runs a background task, its end starts the next one, and a disabled bot refuses to run', async () => {
	test.setTimeout(60_000);
	const { app, page, userDataDir } = await launchMain({ baseUrl });
	try {
		const first = randomUUID();
		const second = randomUUID();
		const bot = await page.evaluate(
			([first, second]) =>
				window.bots.create({
					name: 'Ada',
					description: 'Writes the reports.',
					avatar: { from: '#111111', to: '#222222', angle: 90, shadow: 'none' },
					tools: [],
					tasks: [
						{ id: first, text: 'Write the morning report' },
						{ id: second, text: 'File the morning report', trigger: { kind: 'task', task: first, on: 'end' } },
					],
				}),
			[first, second]
		);
		expect(bot.tasks?.map((task) => task.id)).toEqual([first, second]);
		await page.evaluate(([id, task]) => window.bots.run(id, task), [bot.id, first]);
		const runs = (): Promise<(string | undefined)[][]> =>
			page.evaluate(
				async (id) =>
					((await window.bots.list()).find((item) => item.id === id)?.runs ?? [])
						.map((run) => [run.task, run.trigger, run.error])
						.reverse(),
				bot.id
			);
		await expect.poll(runs, { timeout: 20_000 }).toEqual([
			[first, 'manual', undefined],
			[second, 'task', undefined],
		]);
		expect(requests.some((body) => body.includes('Write the morning report'))).toBe(true);
		expect(requests.some((body) => body.includes('File the morning report') && body.includes('The report is ready.'))).toBe(true);
		await expect(page.locator('[data-slot="home-sidebar"]').getByText('Ada', { exact: true })).toBeVisible();

		await page.evaluate(async (id) => {
			const { name, description, avatar, tools, tasks } = (await window.bots.list()).find((item) => item.id === id)!;
			await window.bots.update(id, { name, description, avatar, tools, tasks, disabled: true });
		}, bot.id);
		await expect(page.evaluate(([id, task]) => window.bots.run(id, task), [bot.id, first])).rejects.toThrow();
		await page.waitForTimeout(1_000);
		expect(requests.filter((body) => body.includes('Your name is Ada.'))).toHaveLength(2);
		expect(await runs()).toHaveLength(2);
	} finally {
		await closeApp(app, userDataDir);
	}
});

test('a background task of the assistant runs from its page and shows what it answered', async () => {
	test.setTimeout(60_000);
	const { app, page, userDataDir } = await launchMain({ baseUrl });
	try {
		await page.evaluate(() => window.tasks.setRuntime('custom', 'test-model'));
		const task = await page.evaluate(() => window.tasks.create({ name: 'Morning report', prompt: 'Write the morning report', toolsAllow: [] }));
		await page.evaluate((id) => {
			window.location.hash = `#/tasks/${id}`;
		}, task.id);
		await expect(page.getByText('Morning report', { exact: true }).first()).toBeVisible();
		await page.evaluate((id) => window.tasks.runNow(id), task.id);
		await expect
			.poll(() => page.evaluate(async (id) => (await window.tasks.history(id)).length, task.id), { timeout: 20_000 })
			.toBe(1);
		expect(requests.some((body) => body.includes('Write the morning report'))).toBe(true);
		const session = await page.evaluate(
			async (id) => (await window.tasks.list()).find((item) => item.id === id)?.sessionIds?.at(-1),
			task.id
		);
		expect(session).toBeTruthy();
		await page.evaluate(([id, session]) => {
			window.location.hash = `#/tasks/${id}/${session}`;
		}, [task.id, session]);
		await expect(page.locator('#history-panel').getByText('The report is ready.')).toBeVisible();
		await expect(page.getByText('This page crashed')).toHaveCount(0);
	} finally {
		await closeApp(app, userDataDir);
	}
});
