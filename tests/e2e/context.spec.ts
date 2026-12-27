import { expect, test } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { launchMain } from './helpers';
import { closeApp } from './close';

test('context label keeps custom limits unavailable and resolves catalog limits', async () => {
	const server = createServer((request, response) => {
		if (request.url === '/v1/models') {
			response.setHeader('content-type', 'application/json');
			response.end(JSON.stringify({ data: [{ id: 'context-test' }] }));
		} else if (request.url === '/v1/chat/completions') {
			response.setHeader('content-type', 'text/event-stream');
			for (const chunk of [
				{ choices: [{ index: 0, delta: { role: 'assistant', content: 'Context tracking verified.' }, finish_reason: null }] },
				{ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 16000, completion_tokens: 384, prompt_tokens_details: { cached_tokens: 8000 } } },
			]) response.write(`data: ${JSON.stringify(chunk)}\n\n`);
			response.end('data: [DONE]\n\n');
		} else {
			response.statusCode = 404;
			response.end('{}');
		}
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const address = server.address();
	if (!address || typeof address === 'string') throw new Error('Local test server unavailable');
	const baseUrl = `http://127.0.0.1:${address.port}/v1`;
	const { app, page, userDataDir } = await launchMain({ baseUrl, modelId: 'context-test' });
	try {
		await expect(page).toHaveURL(/#\/?home$/);
		const plugin = path.join(userDataDir, 'plugins', 'context-fixture');
		const model = path.join(plugin, 'models', 'fixture');
		await mkdir(model, { recursive: true });
		await writeFile(path.join(plugin, 'manifest.json'), JSON.stringify({
			schemaVersion: 5, id: 'context-fixture', title: 'Context fixture',
			version: '1.0.0', description: 'Test model', author: 'Test', authentication: 'none',
		}));
		await writeFile(path.join(model, 'manifest.json'), JSON.stringify({
			id: 'fixture', name: 'Fixture', type: 'large-language-model',
			authentication: 'none', location: 'local', url: baseUrl, baseUrl,
			metadata: { protocol: 'chat-completions', contextWindow: 400_000, promptAttachments: [] },
		}));
		await page.evaluate(() => window.plugins.setEnabled('context-fixture', true));
		const usage = page.locator('[data-slot="home-composer-shell"]').getByRole('button', { name: /^(Estimated context|Context)/ });
		const editor = page.locator('[data-slot="home-composer-shell"] [role="textbox"]');
		await expect(usage).toHaveCSS('font-size', '10px');
		const field = editor.locator('xpath=ancestor::*[@data-slot="input-group"][1]');
		const bounds = await field.boundingBox();
		expect((await usage.boundingBox())!.y).toBeGreaterThanOrEqual(bounds!.y + bounds!.height);
		await editor.fill('Please say hello.');
		await editor.press('Enter');
		await expect(page.getByText('Context tracking verified.', { exact: true })).toBeVisible();
		const stats = usage.locator('..');
		await expect(stats).toContainText('1 turn');
		await expect(stats).toContainText('0 steps');
		await expect(stats).toContainText('16.4K tok');
		await expect(stats).toContainText('Cache hit 50%');
		await expect(usage).toHaveText('Context —');
		await expect(usage).toHaveAttribute('aria-label', 'Context window unavailable');
		await expect(page.getByRole('button', { name: 'Stop generation' })).toHaveCount(0);
		await editor.focus();
		for (
			let index = 0;
			index < 12 &&
			!(await usage.evaluate((element) => element === document.activeElement));
			index += 1
		)
			await page.keyboard.press('Tab');
		await expect(usage).toBeFocused();
		await expect(
			page.locator('[data-slot="tooltip-content"]').filter({ hasText: 'The provider has not reported a context limit for this model.' })
		).toBeVisible();
		await editor.fill('x'.repeat(3000));
		await expect(usage).toHaveAttribute('aria-label', 'Context window unavailable');
		await editor.fill('');
		await page.reload();
		await expect(usage).toHaveText('Context —');
		await expect(usage).toHaveAttribute('aria-label', 'Context window unavailable');
		await page.getByRole('button', { name: 'Change model' }).click();
		await page.getByRole('button', { name: 'Context fixture' }).click();
		await page.getByRole('menuitemradio', { name: 'Fixture' }).click();
		await expect(usage).toHaveAttribute('aria-label', /400[,.]000 tokens/);
		await expect(usage).toHaveAttribute('aria-label', /^Estimated context/);
		await expect(usage).toHaveText('Context 0%');
		await editor.fill('x'.repeat(3000));
		await expect(usage).toHaveAttribute('aria-label', /^Estimated context: 1[,.]?0\d{2} \/ 400[,.]000 tokens/);
		await expect(page.getByText('This page crashed')).toHaveCount(0);
	} finally {
		await closeApp(app, userDataDir);
		await new Promise<void>((resolve) => server.close(() => resolve()));
	}
});
