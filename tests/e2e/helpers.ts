import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(dirname, '../..');

/**
 * Launch the built Electron app and return the app handle plus its first window.
 * Requires a prior `npm run build` so that out/main, out/preload and out/renderer exist.
 */
export async function launchApp(
	extraArgs: string[] = [],
	dataDir?: string
): Promise<{
	app: ElectronApplication;
	page: Page;
	userDataDir: string;
}> {
	const userDataDir = dataDir ?? (await mkdtemp(path.join(os.tmpdir(), 'kucedr-e2e-')));
	let app: ElectronApplication | undefined;
	try {
		app = await electron.launch({
			args: [`--user-data-dir=${userDataDir}`, APP_ROOT, ...extraArgs],
			// ponytail: force production renderer (loadFile) even if a dev URL leaked into env
			env: {
				...process.env,
				NODE_ENV: 'production',
				ELECTRON_RENDERER_URL: '',
				SHELL: '/bin/sh',
				GIT_ALLOW_PROTOCOL: 'file',
				KUCEDR_E2E_DATA_ROOT: userDataDir,
			},
		});
		const page = await app.firstWindow();
		await page.waitForLoadState('domcontentloaded');
		return { app, page, userDataDir };
	} catch (error) {
		await app?.close().catch(() => undefined);
		await rm(userDataDir, { recursive: true, force: true });
		throw error;
	}
}

export async function launchMain({
	baseUrl,
	modelId = 'test-model',
}: { baseUrl?: string; modelId?: string } = {}): Promise<{
	app: ElectronApplication;
	page: Page;
	userDataDir: string;
}> {
	const server = baseUrl
		? undefined
		: createServer((request, response) => {
				if (request.url === '/v1/chat/completions') {
					response.setHeader('content-type', 'text/event-stream');
					response.write(
						`data: ${JSON.stringify({ choices: [{ index: 0, delta: { role: 'assistant', content: 'Test reply.' }, finish_reason: 'stop' }] })}\n\n`
					);
					response.end('data: [DONE]\n\n');
				} else {
					response.setHeader('content-type', 'application/json');
					response.end(JSON.stringify({ data: [{ id: modelId }] }));
				}
			});
	if (server) await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const url = baseUrl ?? `http://127.0.0.1:${(server?.address() as AddressInfo).port}/v1`;
	const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'kucedr-e2e-'));
	let app: ElectronApplication | undefined;
	try {
		await mkdir(path.join(userDataDir, 'providers'));
		await writeFile(
			path.join(userDataDir, 'providers', 'settings.json'),
			JSON.stringify({
				models: [{ id: 'custom', name: 'Custom model provider', baseUrl: url, apiKey: 'local-test' }],
			})
		);
		const launched = await launchApp([], userDataDir);
		app = launched.app;
		app.once('close', () => server?.close());
		await launched.page.evaluate(
			async (selection) => {
				await window.agent.setProvider({
					id: 'custom',
					name: 'Custom model provider',
					baseUrl: selection.url,
				});
				await window.agent.setModelId(selection.modelId);
				window.localStorage.setItem('kucedr-auth-local-only', 'true');
			},
			{ url, modelId }
		);
		const [page] = await Promise.all([
			app.waitForEvent('window'),
			launched.page.reload({ waitUntil: 'commit' }),
		]);
		await page.waitForURL(/#\/?home$/);
		await page.locator('[data-slot="split-pane"]').waitFor({ state: 'attached' });
		if (!launched.page.isClosed()) await launched.page.waitForEvent('close');
		return { app, page, userDataDir };
	} catch (error) {
		await app?.close().catch(() => undefined);
		server?.close();
		await rm(userDataDir, { recursive: true, force: true });
		throw error;
	}
}
