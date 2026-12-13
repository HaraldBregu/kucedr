import { test } from '@playwright/test';
import { launchMain } from './helpers';

test('bot sidebar screenshot', async () => {
	const { app, page } = await launchMain();
	await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined);
	await page.evaluate(async () => {
		await window.bots.create({
			name: 'Shotbot',
			prompt: 'You read the news.',
			avatar: { from: '#f00', to: '#00f', angle: 45, shadow: 'none' },
			toolsOff: [],
			online: true,
			tasks: [],
		} as never);
	});
	await page.reload();
	await page.locator('button', { hasText: 'Shotbot' }).first().click({ timeout: 20000 });
	await page.locator('#bot-panel').waitFor({ timeout: 20000 });
	await page.waitForTimeout(1500);
	await page.screenshot({ path: process.env.SHOT! });
	await page.locator('#bot-panel').screenshot({ path: process.env.SHOT!.replace('.png', '-panel.png') });
	await app.close();
});
