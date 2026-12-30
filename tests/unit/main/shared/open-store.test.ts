import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

jest.mock('electron-store', () => jest.requireActual('./conf'));

import { openStore } from '../../../../src/main/shared/open_store';

interface Settings {
	size: number;
	folders: string[];
	theme: { name: string };
	bounds: { width: number } | null;
	extra?: string;
}

const defaults: Settings = { size: 14, folders: [], theme: { name: 'light' }, bounds: null };
let folder: string;
const file = (): string => path.join(folder, 'app.json');
const open = () => openStore<Settings>({ name: 'app', cwd: folder, defaults });
const saved = (): Record<string, unknown> => JSON.parse(readFileSync(file(), 'utf8'));

beforeEach(() => {
	folder = mkdtempSync(path.join(tmpdir(), 'kucedr-open-store-'));
});
afterEach(() => {
	jest.restoreAllMocks();
	rmSync(folder, { recursive: true, force: true });
});

it('reads the default for a value of the wrong type and keeps the others', () => {
	writeFileSync(file(), JSON.stringify({ size: '16', folders: {}, theme: ['dark'], bounds: { width: 5 }, extra: 'kept' }));

	expect(open().store).toEqual({ size: 14, folders: [], theme: { name: 'light' }, bounds: { width: 5 }, extra: 'kept' });
});

it('reads the default for a value that is null', () => {
	writeFileSync(file(), JSON.stringify({ size: null, folders: ['/a'] }));

	const store = open();

	expect(store.get('size')).toBe(14);
	expect(store.get('folders')).toEqual(['/a']);
});

it('leaves a value it could not use in the file until another one is saved', () => {
	writeFileSync(file(), JSON.stringify({ size: '16', folders: ['/a'] }));
	const store = open();

	store.set('folders', ['/b']);
	expect(saved()).toEqual(expect.objectContaining({ size: '16', folders: ['/b'] }));

	store.set('size', 18);
	expect(saved()).toEqual(expect.objectContaining({ size: 18, folders: ['/b'] }));
	expect(open().get('size')).toBe(18);
});

it.each([
	['is cut off', '{"size": 16'],
	['holds a list', '["size"]'],
	['is empty', ''],
])('sets a file aside that %s and starts on the defaults', (_name, content) => {
	jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	writeFileSync(file(), content);

	const store = open();

	expect(store.store).toEqual(defaults);
	const aside = readdirSync(folder).filter((name) => name.startsWith('app.json.damaged-'));
	expect(aside).toHaveLength(1);
	expect(readFileSync(path.join(folder, aside[0]), 'utf8')).toBe(content);
	store.set('size', 20);
	expect(open().get('size')).toBe(20);
});
