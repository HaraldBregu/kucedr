import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-login-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;

import { shell } from 'electron';
import { login } from '../../../../src/main/providers/login';

const logger = { info: jest.fn() };
const visit = (address: string): Promise<number> =>
	new Promise((resolve, reject) => {
		http
			.get(address, { agent: false }, (response) => {
				response.resume();
				response.once('end', () => resolve(response.statusCode ?? 0));
			})
			.once('error', reject);
	});
const browser = (answer: (redirect: URL, state: string) => Promise<unknown>) => {
	const seen: { url?: URL } = {};
	jest.mocked(shell.openExternal).mockImplementation(async (address) => {
		seen.url = new URL(address);
		const redirect = new URL(seen.url.searchParams.get('redirect_uri') ?? '');
		void answer(redirect, seen.url.searchParams.get('state') ?? '');
	});
	return seen;
};
const finish = (redirect: URL, params: Record<string, string>): Promise<number> => {
	const url = new URL(redirect);
	for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
	return visit(url.href);
};
const start = () => login('https://login.test/authorize?client_id=kucedr', 'https://login.test/token', logger);

afterEach(() => jest.restoreAllMocks());
afterAll(() => rmSync(data, { recursive: true, force: true }));

it('signs in through the browser and proves that it is the app that asked', async () => {
	const token = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ access_token: ' secret-token ', expires_in: 60 })));
	const seen = browser((redirect, state) => finish(redirect, { code: 'one-time', state }));

	await expect(start()).resolves.toBe('secret-token');

	expect(seen.url?.searchParams.get('client_id')).toBe('kucedr');
	expect(seen.url?.searchParams.get('redirect_uri')).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/callback$/);
	expect(seen.url?.searchParams.get('code_challenge_method')).toBe('S256');
	const [url, init] = token.mock.calls[0];
	const body = JSON.parse(String(init?.body));
	expect([url, body.code]).toEqual(['https://login.test/token', 'one-time']);
	expect(createHash('sha256').update(body.code_verifier).digest('base64url')).toBe(seen.url?.searchParams.get('code_challenge'));
	expect(JSON.stringify(logger.info.mock.calls)).not.toContain('secret-token');
});

it('takes no code from a page that does not know what the app asked', async () => {
	const token = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ token: 'mine' })));
	const answers: number[] = [];
	browser(async (redirect, state) => {
		answers.push(await finish(redirect, { code: 'attacker', state: 'guessed' }));
		answers.push(await finish(redirect, { code: 'one-time', state }));
	});

	await expect(start()).resolves.toBe('mine');
	expect(answers[0]).toBe(400);
	expect(JSON.parse(String(token.mock.calls[0][1]?.body)).code).toBe('one-time');
});

it('ends when the user says no or the provider gives no token, and stops listening', async () => {
	const token = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
	let redirect = new URL('http://127.0.0.1');
	browser((address, state) => {
		redirect = address;
		return finish(address, { error: 'access_denied', state });
	});
	await expect(start()).rejects.toThrow('access_denied');
	expect(token).not.toHaveBeenCalled();
	await expect(visit(redirect.href)).rejects.toThrow('ECONNREFUSED');

	browser((address, state) => finish(address, { code: 'one-time', state }));
	await expect(start()).rejects.toThrow();
	token.mockResolvedValue(new Response('no', { status: 500 }));
	await expect(start()).rejects.toThrow('500');
});
