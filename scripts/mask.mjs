// Masking check (roadmap 21.14): canary values typed into a chat must not reach a mock provider, and must come back in the reply.
// Usage: npm run build && npm run mask [-- <app folder>]
import { _electron as electron } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const appDir = path.resolve(process.argv[2] ?? '.');
const PASSWORD = 'Canary7pass9word';
const TERM = 'Canarino Rossi';
const END = 'Masking check complete.';
const lines = ['A', 'B', 'C'].map((letter) => `${letter}canaryKey0123456789`.repeat(4).slice(0, 70));
const canaries = {
	storedKey: 'canary-stored-key-0123456789',
	password: PASSWORD,
	stripeKey: ['sk', 'live', 'c4n4ryC4N4RY'.repeat(2)].join('_'),
	term: TERM,
	email: 'canary.masking@example.com',
	phone: '347 5550142',
	taxCode: 'RSSMRA85T10A562S',
	vatNumber: '01234567897',
	homeFolder: os.homedir(),
	cutKey: lines[0],
};
const message = [
	`password=${PASSWORD} key ${canaries.storedKey} and ${canaries.stripeKey} for ${TERM},`,
	`${canaries.email}, tel ${canaries.phone}, ${canaries.taxCode}, P.IVA ${canaries.vatNumber},`,
	`file ${path.join(os.homedir(), 'Documents', 'canary.txt')},`,
	`-----BEGIN OPENSSH PRIVATE KEY----- ${lines.join(' ')} ${END}`,
].join(' ');
const restated = `Restated canary: ${PASSWORD}`;

const bodies = [];
const server = createServer(async (request, response) => {
	let body = '';
	for await (const chunk of request) body += chunk.toString();
	response.setHeader('content-type', 'application/json');
	if (request.method !== 'POST') return response.end(JSON.stringify({ data: [{ id: 'echo' }] }));
	bodies.push(body);
	const payload = JSON.parse(body);
	if (!payload.stream)
		return response.end(
			JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: 'Canary chat' }, finish_reason: 'stop' }] })
		);
	const last = payload.messages.findLast((entry) => entry.role === 'user');
	const text = typeof last.content === 'string' ? last.content : last.content.map((part) => part.text ?? '').join('');
	response.setHeader('content-type', 'text/event-stream');
	for (const content of `Echo: ${text}`.match(/[\s\S]{1,3}/g))
		response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\n`);
	response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\n`);
	response.end('data: [DONE]\n\n');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;

const dataDir = await mkdtemp(path.join(os.tmpdir(), 'kucedr-mask-'));
const checks = {};
try {
	const app = await electron.launch({
		cwd: appDir,
		args: [`--user-data-dir=${dataDir}`, appDir],
		env: { ...process.env, NODE_ENV: 'production', ELECTRON_RENDERER_URL: '', KUCEDR_E2E_DATA_ROOT: dataDir },
	});
	try {
		const page = await app.firstWindow();
		await page.waitForURL(/#\/?start$/);
		const model = path.join(dataDir, 'plugins', 'mask-check', 'models', 'echo');
		await mkdir(model, { recursive: true });
		await writeFile(
			path.join(dataDir, 'plugins', 'mask-check', 'manifest.json'),
			JSON.stringify({
				schemaVersion: 5, id: 'mask-check', title: 'Masking check',
				version: '1.0.0', description: 'Mock model', author: 'Kucedr', authentication: 'api-key',
			})
		);
		await writeFile(
			path.join(model, 'manifest.json'),
			JSON.stringify({
				id: 'echo', name: 'Echo', type: 'large-language-model',
				authentication: 'api-key', location: 'local', url: baseUrl, baseUrl,
				metadata: { protocol: 'chat-completions', contextWindow: 48_000, defaultOutputTokens: 1024, promptAttachments: [] },
			})
		);
		await page.evaluate(
			async ([apiKey, term]) => {
				await window.plugins.setEnabled('mask-check', true);
				await window.provider.set({ kind: 'models', id: 'mask-check', apiKey });
				await window.agent.setProvider({ id: 'mask-check', name: 'Masking check', baseUrl: '' });
				await window.agent.setModelId('echo');
				const mask = await window.app.getMask();
				await window.app.setMask({ personal: true, terms: [...mask.terms, term] });
				localStorage.setItem('kucedr-auth-local-only', 'true');
				sessionStorage.setItem('kucedr-onboarding-started', 'true');
			},
			[canaries.storedKey, TERM]
		);
		await page.reload().catch(() => undefined);
		let chat;
		for (let tries = 0; tries < 40 && !chat; tries++) {
			await new Promise((resolve) => setTimeout(resolve, 500));
			chat = app.windows().find((window) => /#\/?home$/.test(window.url()));
		}
		if (!chat) throw new Error(`Home did not open after setup: ${JSON.stringify(app.windows().map((window) => window.url()))}`);
		const editor = chat.locator('[data-slot="home-composer-shell"] [role="textbox"]');
		await editor.fill(message);
		await editor.press('Enter');
		const reply = chat.locator('[data-chat-response]').last();
		await reply.getByText(END).waitFor({ timeout: 60_000 });
		const shown = await reply.innerText();
		const first = bodies.join('\n');
		checks.messageSentMasked = first.includes('password=[SECRET_');
		for (const [name, canary] of Object.entries(canaries))
			checks[`${name}NotSent`] = !first.includes(JSON.stringify(canary).slice(1, -1));
		checks.userTurnShowsValue = await chat.locator('[data-chat-turn]').getByText(PASSWORD).first().isVisible();
		checks.replyRestored = shown.includes(`password=${PASSWORD}`) && !/\[[A-Z_]+_\d+\]/.test(shown);
		checks.badgeShown = await chat
			.getByText(/Hidden from the model|Nascosto al modello/)
			.first()
			.isVisible();
		const before = bodies.length;
		const answer = await chat.evaluate(([text, sessionId]) => window.agent.send(text, { sessionId }), [restated, randomUUID()]);
		const second = bodies.slice(before).join('\n');
		checks.restatedSentMasked = second.includes('Restated canary: [SECRET_');
		checks.restatedNotSent = !second.includes(PASSWORD);
		checks.restatedRestored = answer.includes(restated);
	} finally {
		const child = app.process();
		const exited = new Promise((resolve) =>
			child.exitCode !== null || child.signalCode !== null ? resolve() : child.once('exit', resolve)
		);
		await Promise.race([app.close(), exited]);
	}
} finally {
	server.close();
	await rm(dataDir, { recursive: true, force: true });
}

console.table(checks);
console.log(JSON.stringify(checks));
process.exit(Object.values(checks).some((ok) => !ok) ? 1 : 0);
