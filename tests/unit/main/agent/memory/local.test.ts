import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { localProvider } from '../../../../../src/main/memory/local';
import { sweepLeftovers } from '../../../../../src/main/memory/sweep';
import { unlogged } from '../../../../../src/main/memory/unlogged';
import { getResolvedProvider } from '../../../../../src/main/settings_store';

jest.mock('../../../../../src/main/settings_store', () => ({ getResolvedProvider: jest.fn() }));

it.each([
	['http://localhost:11434', true],
	['http://127.0.0.1:11434/v1', true],
	['http://[::1]:11434', true],
	['https://api.example.com', false],
	['https://localhost.example.com', false],
	['https://127.0.0.1.example.com', false],
	['http://192.168.1.10:11434', false],
	['not an address', false],
	['', false],
])('takes a provider at %s as local: %s', (baseURL, local) => {
	jest.mocked(getResolvedProvider).mockReturnValue({ id: 'provider', apiKey: '', baseURL } as never);
	expect(localProvider('provider')).toBe(local);
});

it('takes a provider that is gone as local, so nothing said with it leaves the computer', () => {
	jest.mocked(getResolvedProvider).mockReturnValue(undefined as never);
	expect(localProvider('provider')).toBe(true);
});

it('removes half-written files and nothing else', async () => {
	const folder = mkdtempSync(path.join(os.tmpdir(), 'kucedr-memory-sweep-'));
	for (const name of ['.MEMORY.md.1.tmp', 'MEMORY.md', 'notes.tmp', '.hidden']) writeFileSync(path.join(folder, name), '');
	await sweepLeftovers(folder);
	expect(readdirSync(folder).sort()).toEqual(['.hidden', 'MEMORY.md', 'notes.tmp']);
	rmSync(folder, { recursive: true });
	await expect(sweepLeftovers(folder)).resolves.toBeUndefined();
});

it('leaves only the log of the chat itself out of its memory', () => {
	const own = '- Session on 2026-12-01: chose Rust. <!-- kucedr:source:chat -->';
	const rest = ['- Uses Rust. <!-- kucedr:source:chat -->', '- Session on 2026-12-02: chose Go. <!-- kucedr:source:other -->'];
	expect(unlogged([own, ...rest].join('\n'), 'CHAT')).toBe(rest.join('\n'));
});
