import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { launchMain } from './helpers';
import { closeApp } from './close';

test('reopening a selected model keeps the search field fully visible', async ({ browserName: _browserName }, testInfo) => {
	test.setTimeout(60_000);
	const server = createServer((_request, response) => {
		response.setHeader('content-type', 'application/json');
		response.end(JSON.stringify({ data: Array.from({ length: 30 }, (_, index) => ({ id: `test-model-${index + 1}` })) }));
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const address = server.address();
	if (!address || typeof address === 'string') throw new Error('Local test server unavailable');
	const { app, page, userDataDir } = await launchMain({ baseUrl: `http://127.0.0.1:${address.port}/v1`, modelId: 'test-model-1' });
	try {
		await expect(page).toHaveURL(/#\/?home$/);
		await page.evaluate(() => { location.hash = '#/settings/agent'; });
		const trigger = page.getByRole('button', { name: 'LLM Model', exact: true });
		await trigger.click();
		await page.getByRole('menuitemradio').last().click();
		for (const width of [1100, 390]) {
			await app.evaluate(({ BrowserWindow }, nextWidth) => {
				const win = BrowserWindow.getAllWindows()[0];
				win.setMinimumSize(390, 600);
				win.setSize(nextWidth, 750);
			}, width);
			await trigger.click();
			const dialog = page.getByRole('dialog').filter({ has: page.getByRole('menu', { name: 'LLM Model' }) });
			await expect.poll(() => dialog.getByRole('menu').evaluate((menu) => menu.scrollTop)).toBeGreaterThan(0);
			await expect.poll(() => dialog.evaluate((content) => getComputedStyle(content).opacity)).toBe('1');
			const search = dialog.getByRole('textbox');
			await search.press('ArrowLeft');
			await expect(search).toBeFocused();
			await expect(search).toHaveCSS('outline-style', 'none');
			await page.screenshot({ path: testInfo.outputPath(`model-picker-${width}.png`) });
			await expect.poll(() => dialog.evaluate((content) => content.scrollTop)).toBe(0);
			expect(await dialog.evaluate((content) => {
				const input = content.querySelector('input')!;
				const menu = content.querySelector('[role="menu"]')!;
				const selected = menu.querySelector('[aria-checked="true"]')!;
				const bounds = content.getBoundingClientRect();
				const searchBounds = input.getBoundingClientRect();
				const menuBounds = menu.getBoundingClientRect();
				const selectedBounds = selected.getBoundingClientRect();
				const searchVisible = content.dataset.side === 'top'
					? searchBounds.top >= menuBounds.bottom && searchBounds.bottom <= bounds.bottom
					: searchBounds.top >= bounds.top && searchBounds.bottom <= menuBounds.top;
				return searchVisible && selectedBounds.top >= menuBounds.top - 1 && selectedBounds.bottom <= menuBounds.bottom + 1;
			})).toBe(true);
			await trigger.click();
			await expect(dialog).toBeHidden();
		}
	} finally {
		await closeApp(app, userDataDir);
		await new Promise<void>((resolve) => server.close(() => resolve()));
	}
});
