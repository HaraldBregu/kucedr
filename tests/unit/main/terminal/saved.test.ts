import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { kept } from '../../../../src/main/terminal/kept';
import { saved } from '../../../../src/main/terminal/saved';

let root: string;

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'kept-sessions-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('knows a Claude Code session in any project of the folder it is given', () => {
	expect(saved('own-1', root)).toBe(false);
	mkdirSync(path.join(root, 'projects', '-a'), { recursive: true });
	mkdirSync(path.join(root, 'projects', '-b'), { recursive: true });
	writeFileSync(path.join(root, 'projects', '-b', 'own-1.jsonl'), '');
	expect(saved('own-1', root)).toBe(true);
	expect(saved('own', root)).toBe(false);
});

it('knows an OpenCode session in the database the environment names', () => {
	const make = (file: string, id: string): void => {
		mkdirSync(path.dirname(file), { recursive: true });
		const database = new DatabaseSync(file);
		database.exec('CREATE TABLE session (id TEXT)');
		database.prepare('INSERT INTO session VALUES (?)').run(id);
		database.close();
	};
	make(path.join(root, 'opencode', 'opencode.db'), 'ses_1');
	make(path.join(root, 'other.db'), 'ses_2');
	expect(kept('ses_1', { XDG_DATA_HOME: root })).toBe(true);
	expect(kept('ses_2', { XDG_DATA_HOME: root })).toBe(false);
	expect(kept('ses_2', { XDG_DATA_HOME: root, OPENCODE_DB: path.join(root, 'other.db') })).toBe(true);
	expect(kept('ses_1', { XDG_DATA_HOME: path.join(root, 'none') })).toBe(false);
	writeFileSync(path.join(root, 'broken.db'), 'not a database');
	expect(kept('ses_1', { OPENCODE_DB: path.join(root, 'broken.db') })).toBe(false);
});
