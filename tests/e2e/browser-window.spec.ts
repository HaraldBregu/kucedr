import { expect, test } from '@playwright/test';
import { closeApp } from './close';
import { launchMain } from './helpers';

test('the browser moves into its own window and back beside the chat with its tabs', async () => {
	test.setTimeout(60_000);
	const { app, page, userDataDir } = await launchMain();
	try {
		const state = (): Promise<{ ids: string[]; detached: boolean }> =>
			page.evaluate(async () => {
				const { tabs, detached } = await window.browserPane.state();
				return { ids: tabs.map((tab) => tab.targetId), detached: detached === true };
			});
		await page.evaluate(() => window.browserPane.command({ command: 'new', chat: window.localStorage.getItem('chat-session-id')! }));
		await page.evaluate(() => window.browserPane.command({ command: 'new', chat: window.localStorage.getItem('chat-session-id')! }));
		await expect.poll(async () => (await state()).ids.length).toBe(2);
		const { ids } = await state();

		const [browser] = await Promise.all([app.waitForEvent('window'), page.evaluate(() => window.browserPane.detach())]);
		await expect(browser).toHaveURL(/browser\.html/);
		await expect.poll(state).toEqual({ ids, detached: true });
		await expect(browser.getByLabel('Address', { exact: true })).toBeVisible();

		await browser.close();
		await expect.poll(state).toEqual({ ids, detached: false });
		await expect(page.getByText('This page crashed')).toHaveCount(0);
	} finally {
		await closeApp(app, userDataDir);
	}
});
