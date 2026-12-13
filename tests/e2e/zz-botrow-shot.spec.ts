import { expect, test } from '@playwright/test';
import { launchMain } from './helpers';

test('bot avatar editable when not editing', async () => {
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
	await page.locator('#bot-panel').waitFor({ timeout: 20000 });
	await page.waitForTimeout(2000);
	await page.locator('#bot-panel').getByRole('button', { name: 'Edit avatar' }).click();
	await page.getByRole('button', { name: 'Next' }).click();
	await page.waitForTimeout(1500);
	await page.screenshot({ path: process.env.SHOT! });
	const image = await page.evaluate(async () => (await window.bots.list())[0].avatar.image);
	console.log('saved avatar image:', image);
	expect(image).not.toBe('architect');
	await app.close();
});
