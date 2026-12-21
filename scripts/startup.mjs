// Startup check (audit 18): of a built app, the time from launch to a chat that can be typed in, the JavaScript the chat
// window has compiled by then, and the first and second open of a note and of a sheet. Every launch starts from a copy of
// one seeded profile; the launch after seeding is a warm-up and is not counted. Prints the median and range of each figure.
// Usage: npm run build && npm run perf:startup [-- <app folder or built main/index.js> [launches]]
import { _electron as electron } from '@playwright/test';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';

const target = path.resolve(process.argv[2] ?? '.');
const RUNS = Number(process.argv[3] ?? 5);
const OPENS = [
	['notes.md', 'perf-note-marker', 'editorMs'],
	['table.csv', 'perf-cell-marker', 'sheetMs'],
	['notes.md', 'perf-note-marker', 'editorAgainMs'],
	['table.csv', 'perf-cell-marker', 'sheetAgainMs'],
];

const server = createServer((request, response) => {
	response.setHeader('content-type', 'application/json');
	response.end(JSON.stringify({ data: [{ id: 'perf-test' }] }));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/v1`;

const seed = await mkdtemp(path.join(os.tmpdir(), 'kucedr-startup-seed-'));
await mkdir(path.join(seed, 'providers'));
await mkdir(path.join(seed, 'workspace'));
await writeFile(
	path.join(seed, 'providers', 'settings.json'),
	JSON.stringify({ models: [{ id: 'custom', name: 'Custom model provider', baseUrl: url, apiKey: 'perf' }] })
);
await writeFile(
	path.join(seed, 'workspace', 'notes.md'),
	`# Perf note\n\n${'A paragraph of the note. '.repeat(40)}\n\nperf-note-marker\n`
);
await writeFile(
	path.join(seed, 'workspace', 'table.csv'),
	`${Array.from({ length: 200 }, (_, row) => Array.from({ length: 8 }, (_, column) => `r${row}c${column}`).join(',')).join('\n')}\nperf-cell-marker,1,2,3,4,5,6,7\n`
);

const runs = [];
try {
	// Run -1 seeds the profile, run 0 warms up, the rest are counted.
	for (let run = -1; run <= RUNS; run += 1) {
		const root = run < 0 ? seed : await mkdtemp(path.join(os.tmpdir(), 'kucedr-startup-run-'));
		if (run >= 0) await cp(seed, root, { recursive: true });
		const started = performance.now();
		const app = await electron.launch({
			args: [`--user-data-dir=${root}`, target],
			env: { ...process.env, NODE_ENV: 'production', ELECTRON_RENDERER_URL: '', KUCEDR_E2E_DATA_ROOT: root },
		});
		try {
			if (run < 0) {
				const first = await app.firstWindow();
				await first.waitForLoadState('domcontentloaded');
				await first.evaluate(async (base) => {
					await window.agent.setProvider({ id: 'custom', name: 'Custom model provider', baseUrl: base });
					await window.agent.setModelId('perf-test');
					await window.app.setUpdateChannel('off');
					localStorage.setItem('kucedr-auth-local-only', 'true');
					sessionStorage.setItem('kucedr-onboarding-started', 'true');
				}, url);
				await first.reload({ waitUntil: 'commit' });
			}
			let page;
			while (!page) {
				for (const candidate of app.windows())
					if (await candidate.getByRole('textbox', { name: 'Message your assistant' }).isVisible().catch(() => false))
						page = candidate;
				if (!page) await new Promise((resolve) => setTimeout(resolve, 10));
			}
			const launchMs = performance.now() - started;
			if (run < 0) {
				await new Promise((resolve) => setTimeout(resolve, 1500));
				continue;
			}
			const rendererMs = await page.evaluate(() => performance.now());
			// Every script the window has compiled so far, as the debugger lists them.
			const session = await page.context().newCDPSession(page);
			const scripts = new Map();
			session.on('Debugger.scriptParsed', (script) => {
				if (script.url.startsWith('file:') && script.url.includes('/renderer/')) scripts.set(script.url, script.length);
			});
			await session.send('Debugger.enable');
			await new Promise((resolve) => setTimeout(resolve, 200));
			await session.send('Debugger.disable');
			await session.detach();
			const figures = {
				launchMs,
				rendererMs,
				scriptKB: [...scripts.values()].reduce((sum, length) => sum + length, 0) / 1024,
				scriptFiles: scripts.size,
			};
			await page.evaluate(() => {
				window.location.hash = '#/workspace';
			});
			await page.locator('[data-slot="workspace-sidebar"]').getByText('notes.md', { exact: true }).waitFor();
			for (const [file, marker, figure] of OPENS) {
				await new Promise((resolve) => setTimeout(resolve, 300));
				// Clicked and timed inside the page, so this script's own waits are not counted.
				figures[figure] = await page.evaluate(
					([name, text]) =>
						new Promise((resolve) => {
							const row = [...document.querySelectorAll('[data-slot="workspace-sidebar"] *')].find(
								(node) => node.childElementCount === 0 && node.textContent === name
							);
							const pane = document.querySelector('[data-slot="split-pane-content"]');
							const from = performance.now();
							const observer = new MutationObserver(() => {
								if (!pane.textContent.includes(text)) return;
								observer.disconnect();
								requestAnimationFrame(() => resolve(performance.now() - from));
							});
							observer.observe(pane, { childList: true, subtree: true, characterData: true });
							row.click();
						}),
					[file, marker]
				);
			}
			if (run > 0) runs.push(figures);
		} finally {
			await Promise.race([app.close(), new Promise((resolve) => setTimeout(resolve, 5000))]);
			if (run >= 0) await rm(root, { recursive: true, force: true }).catch(() => undefined);
		}
	}
} finally {
	server.close();
	await rm(seed, { recursive: true, force: true }).catch(() => undefined);
}

const summary = {};
for (const figure of Object.keys(runs[0])) {
	const values = runs.map((run) => run[figure]).sort((a, b) => a - b);
	summary[figure] = {
		median: Math.round(values[Math.floor(values.length / 2)]),
		min: Math.round(values[0]),
		max: Math.round(values.at(-1)),
	};
}
console.table(summary);
console.log(JSON.stringify({ target, launches: runs.length, summary }));
process.exit(0);
