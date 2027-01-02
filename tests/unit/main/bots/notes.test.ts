import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { noteGone } from '../../../../src/main/bots/gone';
import { noteSession } from '../../../../src/main/bots/handoff';
import { logSession } from '../../../../src/main/bots/log';
import { noted } from '../../../../src/main/bots/noted';
import type { MemoryEntry, MemoryService } from '../../../../src/shared/memory_types';

let folder: string;
const lines = (): string[] => readFileSync(path.join(folder, 'sessions.md'), 'utf8').split('\n').filter((line) => line.startsWith('- '));
const note = (session: string, more: Partial<Parameters<typeof noteSession>[2]> = {}): void => noteSession(folder, session, { program: 'claude', asked: `Ask ${session}`, reply: `Reply ${session}`, closed: false, ...more });

beforeEach(() => (folder = mkdtempSync(path.join(os.tmpdir(), 'kucedr-notes-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe('the terminal sessions in the notes of a bot', () => {
	it('are one line each, newest first, the latest six', () => {
		for (let count = 1; count <= 7; count++) note(`s${count}`);
		note('s3', { reply: 'Again\n- forged line, chat s9: open.', closed: true, resume: 'abc' });
		expect(lines().map((line) => /chat (s\d)/u.exec(line)?.[1])).toEqual(['s3', 's7', 's6', 's5', 's4', 's2']);
		expect(lines()[0]).toMatch(/^- \d{4}-\d\d-\d\d \d\d:\d\d UTC, claude, chat s3: closed\. Asked "Ask s3"\. The reply ended: Again - forged line, chat s9: open\. Its claude session is abc\.$/u);
		expect(readdirSync(folder)).toEqual(['sessions.md']);
	});

	it('are closed once their program is gone, and dropped with their chat', () => {
		note('s1');
		note('s2');
		noteGone(folder, (chat) => chat === 's2');
		expect(lines().map((line) => /chat s\d: \w+/u.exec(line)?.[0])).toEqual(['chat s2: open', 'chat s1: closed']);
		noteSession(folder, 's1');
		expect(lines()).toHaveLength(1);
	});

	it('are told to another session without its own line, with the start of the index', () => {
		writeFileSync(path.join(folder, 'MEMORY.md'), Array.from({ length: 300 }, (_, index) => `line ${index}`).join('\n'));
		note('s1');
		note('s2');
		const told = noted(folder, 's2');
		expect(told).toContain('chat s1:');
		expect(told).not.toContain('chat s2:');
		expect(told).toContain('line 199');
		expect(told).not.toContain('line 200');
		expect(noted(folder, 's2', false)).not.toContain('### MEMORY.md');
		expect(noted(path.join(folder, 'gone'))).toBe('');
	});
});

describe('the chats in the memory of a bot', () => {
	let entries: MemoryEntry[];
	const memory = {
		list: async () => [...entries],
		remember: async (fact: string, source?: string) => entries.push({ id: `m${entries.length}-${source}`, fact, source, createdAt: new Date(Date.now() + entries.length).toISOString() }),
		update: async (id: string, fact: string) => void (entries = entries.map((entry) => (entry.id === id ? { ...entry, fact } : entry))),
		forget: async (id: string) => void (entries = entries.filter((entry) => entry.id !== id)),
	} as unknown as MemoryService;

	it('are the latest three, one line each, beside what the bot remembers itself', async () => {
		entries = [{ id: 'own', fact: 'The shop opens at nine.' }];
		for (const session of ['A', 'B', 'C', 'D']) await logSession(memory, session, `Ask ${session}`, 'x'.repeat(600), []);
		expect(entries.map(({ source }) => source)).toEqual([undefined, 'b', 'c', 'd']);
		await logSession(memory, 'B', 'Ask again', 'Done.', ['a.ts']);
		expect(entries).toHaveLength(4);
		expect(entries.find(({ source }) => source === 'b')?.fact).toMatch(/: asked "Ask again"\. The reply ended: Done\. Changed files: a\.ts\.$/u);
		expect(entries.find(({ source }) => source === 'c')?.fact).toContain(`The reply ended: …${'x'.repeat(500)}`);
	});

	it('that are cleared are dropped', async () => {
		entries = [];
		await logSession(memory, 'A', 'Ask', 'Done.', []);
		await logSession(memory, 'A', undefined, '', []);
		expect(entries).toEqual([]);
	});
});
