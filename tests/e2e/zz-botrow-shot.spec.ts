import { expect, test } from '@playwright/test';
import { launchMain } from './helpers';

test('bot sidebar sections', async () => {
	const { app, page } = await launchMain();
	await page.evaluate(async () => {
		await window.bots.create({
			name: 'Shotbot',
			prompt: 'You read the news.',
			avatar: { from: '#ff0000', to: '#0000ff', image: 'architect', angle: 45, shadow: 'none' },
			toolsOff: [],
			tasks: [],
		} as never);
	});
	await page.reload();
	await page.locator('button', { hasText: 'Shotbot' }).first().click({ timeout: 20000 });
	await page.waitForTimeout(1500);
	await page.keyboard.type('Hello there');
	await page.keyboard.press('Enter');
	const panel = page.locator('#bot-panel');
	await panel.waitFor({ timeout: 20000 });
	await page.waitForTimeout(2000);
	await panel.getByRole('button', { name: 'Agent' }).click();
	await page.waitForTimeout(800);
	await expect(panel.getByText('Runs on')).toBeHidden();
	expect(await page.evaluate(() => typeof window.bots.openMemory)).toBe('function');
	await panel.screenshot({ path: process.env.SHOT! });
	await app.close();
});
