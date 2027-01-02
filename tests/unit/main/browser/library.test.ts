import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-library-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;

let mockKeystore = true;
jest.mock('../../../../src/main/shared/safe_storage', () => ({ isSafeStorageAvailable: () => mockKeystore }));

import { phrase } from '../../../../src/main/phrase';

const vault = path.join(root, 'settings', 'vault.json');
let folder: string;
let count = 0;

function start(directory = folder, id = 'default') {
	let started!: ReturnType<typeof attach>;
	jest.isolateModules(() => {
		started = attach(directory, id);
	});
	return started;
}

function attach(directory: string, id: string) {
	const { workspaceScope } = jest.requireActual<typeof import('../../../../src/main/workspaces/scope')>('../../../../src/main/workspaces/scope');
	const modules = {
		...jest.requireActual<typeof import('../../../../src/main/browser/library')>('../../../../src/main/browser/library'),
		...jest.requireActual<typeof import('../../../../src/main/browser/history')>('../../../../src/main/browser/history'),
		...jest.requireActual<typeof import('../../../../src/main/browser/visit')>('../../../../src/main/browser/visit'),
		...jest.requireActual<typeof import('../../../../src/main/browser/suggest')>('../../../../src/main/browser/suggest'),
		...jest.requireActual<typeof import('../../../../src/main/browser/import')>('../../../../src/main/browser/import'),
		...jest.requireActual<typeof import('../../../../src/main/browser/bookmarks')>('../../../../src/main/browser/bookmarks'),
		...jest.requireActual<typeof import('../../../../src/main/browser/forms')>('../../../../src/main/browser/forms'),
		...jest.requireActual<typeof import('../../../../src/main/browser/addresses')>('../../../../src/main/browser/addresses'),
	};
	const workspace = { id, browser: directory } as never;
	return Object.fromEntries(
		Object.entries(modules).map(([name, value]) => [
			name,
			typeof value === 'function'
				? (...args: unknown[]) => workspaceScope.run(workspace, () => (value as (...args: unknown[]) => unknown)(...args))
				: value,
		])
	) as unknown as typeof modules;
}

const stored = (name: string) => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
const page = (name: string, inside?: string) => ({ url: `https://${name}.example/`, title: name, ...(inside ? { folder: inside } : {}) });

beforeEach(() => {
	folder = path.join(root, `browser-${(count += 1)}`);
	fs.mkdirSync(folder, { recursive: true });
	fs.rmSync(vault, { force: true });
	jest.useFakeTimers({ now: Date.UTC(2026, 0, 1) });
});
afterEach(() => jest.useRealTimers());
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('the file of the bookmarks', () => {
	it('keeps bookmarks, folders and the search engine over a restart', () => {
		const saved = { bookmarks: [page('a', 'Work')], folders: ['Empty'], search: 'https://www.google.com/search?q=%s' };
		start().library(saved);
		expect(start().library()).toEqual(saved);
	});

	it('comes back from its last copy when damaged, and the damaged file is set aside', () => {
		const first = start();
		first.library({ bookmarks: [page('a')], search: 's' });
		first.library({ bookmarks: [page('a'), page('b')], search: 's' });
		fs.writeFileSync(path.join(folder, 'library.json'), '{"bookmarks":[');
		expect(start().library().bookmarks).toEqual([page('a')]);
		const [aside] = fs.readdirSync(folder).filter((name) => name.includes('damaged'));
		expect(fs.readFileSync(path.join(folder, aside), 'utf8')).toBe('{"bookmarks":[');
	});

	it('starts empty when both are unreadable, without losing either', () => {
		fs.writeFileSync(path.join(folder, 'library.json'), 'x');
		fs.writeFileSync(path.join(folder, 'library.json.bak'), 'y');
		expect(start().library().bookmarks).toEqual([]);
		expect(fs.readFileSync(path.join(folder, 'library.json.bak'), 'utf8')).toBe('y');
	});

	it('moves the history an earlier version kept in it to its own file', () => {
		const visits = [{ url: 'https://a.example/', title: 'A', visits: 2, last: 5 }];
		fs.writeFileSync(path.join(folder, 'library.json'), JSON.stringify({ bookmarks: [page('a')], search: 's', history: visits }));
		const app = start();
		expect(app.history()).toEqual(visits);
		expect(app.library()).not.toHaveProperty('history');
	});

	it('is neither set aside nor written over while its key is closed', () => {
		const good = { enabled: true, key: Buffer.from(randomBytes(32).toString('base64')).toString('base64') };
		fs.mkdirSync(path.dirname(vault), { recursive: true });
		fs.writeFileSync(vault, JSON.stringify(good));
		const app = start();
		app.library({ bookmarks: [page('a')], search: 's' });
		app.visit('https://a.example/');
		app.history(app.history(), true);
		app.rememberForm('https://a.example', [['city', 'Rome']]);
		const before = fs.readdirSync(folder).sort();
		fs.writeFileSync(vault, JSON.stringify({ ...good, key: 'AAAA' }));
		const closed = start();
		expect(() => closed.library()).toThrow(phrase('vaultClosed'));
		expect(() => closed.history()).toThrow(phrase('vaultClosed'));
		expect(() => closed.visit('https://b.example/')).toThrow(phrase('vaultClosed'));
		expect(() => closed.rememberForm('https://a.example', [['city', 'Paris']])).toThrow(phrase('vaultClosed'));
		expect(fs.readdirSync(folder).sort()).toEqual(before);
		fs.writeFileSync(vault, JSON.stringify(good));
		expect(start().library().bookmarks).toEqual([page('a')]);
		expect(start().history()).toHaveLength(1);
	});

	it('keeps what was typed and saved for forms when the key opens later in the same session', () => {
		fs.mkdirSync(path.dirname(vault), { recursive: true });
		fs.writeFileSync(vault, JSON.stringify({ enabled: true, key: Buffer.from(randomBytes(32).toString('base64')).toString('base64') }));
		const before = start();
		before.rememberForm('https://a.example', [['city', 'Rome']]);
		before.saveAddress(null, { city: 'Rome' });

		mockKeystore = false;
		const app = start();
		expect(() => app.formValues('https://a.example', 'city')).toThrow(phrase('vaultClosed'));
		expect(() => app.listAddresses()).toThrow(phrase('vaultClosed'));
		mockKeystore = true;
		app.rememberForm('https://a.example', [['city', 'Paris']]);
		app.saveAddress(null, { city: 'Paris' });
		expect(start().formValues('https://a.example', 'city')).toEqual(['Paris', 'Rome']);
		expect(start().listAddresses().map(({ city }) => city)).toEqual(['Rome', 'Paris']);
	});

	it('keeps workspaces apart', () => {
		const other = path.join(folder, 'other');
		start().library({ bookmarks: [page('a')], search: 's' });
		expect(start(other, 'other').library().bookmarks).toEqual([]);
	});
});

describe('history', () => {
	it('counts visits, puts the last page first and takes web pages only', () => {
		const app = start();
		app.visit('https://a.example/');
		app.visit('https://b.example/');
		jest.advanceTimersByTime(10);
		app.visit('https://a.example/');
		app.visit('https://a.example/', 'A page');
		app.visit('about:blank');
		app.visit('file:///etc/passwd');
		expect(app.history()).toEqual([
			{ url: 'https://a.example/', title: 'A page', visits: 2, last: Date.UTC(2026, 0, 1) + 10 },
			{ url: 'https://b.example/', title: '', visits: 1, last: Date.UTC(2026, 0, 1) },
		]);
	});

	it('is on disk two seconds after a visit', () => {
		const app = start();
		app.visit('https://a.example/');
		expect(fs.existsSync(path.join(folder, 'history.json'))).toBe(false);
		jest.advanceTimersByTime(2_000);
		expect(stored('history.json')).toHaveLength(1);
	});

	it('waits longer for a page that only keeps changing its title, but not for a visit after it', () => {
		const app = start();
		app.visit('https://a.example/');
		jest.advanceTimersByTime(2_000);
		app.visit('https://a.example/', '(1) Inbox');
		jest.advanceTimersByTime(30_000);
		expect(stored('history.json')[0].title).toBe('');
		app.visit('https://b.example/');
		jest.advanceTimersByTime(2_000);
		expect(stored('history.json').map(({ title }: { title: string }) => title).sort()).toEqual(['', '(1) Inbox']);
		app.visit('https://a.example/', '(2) Inbox');
		jest.advanceTimersByTime(60_000);
		expect(stored('history.json').map(({ title }: { title: string }) => title)).toContain('(2) Inbox');
	});

	it('goes at once when cleared, without a later write bringing it back', () => {
		const app = start();
		app.visit('https://a.example/');
		app.history([], true);
		expect(stored('history.json')).toEqual([]);
		jest.advanceTimersByTime(120_000);
		expect(stored('history.json')).toEqual([]);
	});

	it('sets a damaged file aside and starts again', () => {
		fs.writeFileSync(path.join(folder, 'history.json'), '[{');
		expect(start().history()).toEqual([]);
		expect(fs.readdirSync(folder)).toEqual([expect.stringMatching(/^history\.json\.damaged-/)]);
	});

	it('keeps the latest five thousand pages', () => {
		const app = start();
		app.history(Array.from({ length: 5_010 }, (_, last) => ({ url: `https://a.example/${last}`, title: '', visits: 1, last })));
		expect(app.history()).toHaveLength(5_000);
		expect(app.history().at(-1)?.last).toBe(10);
	});
});

it('suggests bookmarks first, then the pages visited most', () => {
	const app = start();
	app.library({ bookmarks: [{ url: 'https://saved.example/news', title: 'Saved' }], search: 's' });
	app.history([
		{ url: 'https://rare.example/news', title: 'Rare', visits: 1, last: 9 },
		{ url: 'https://often.example/', title: 'Daily NEWS', visits: 40, last: 1 },
		{ url: 'https://saved.example/news', title: 'Saved', visits: 90, last: 2 },
		...Array.from({ length: 10 }, (_, at) => ({ url: `https://x${at}.example/news`, title: '', visits: 0, last: 0 })),
	]);
	const found = app.suggest('News ');
	expect(found.slice(0, 3).map(({ url }) => url)).toEqual(['https://saved.example/news', 'https://often.example/', 'https://rare.example/news']);
	expect(found).toHaveLength(8);
	expect(app.suggest('n')).toEqual([]);
});

describe('importing from another browser', () => {
	const ALL = { bookmarks: true, history: true, settings: true };
	const at = Date.UTC(2025, 11, 31);
	const file = (name: string, content: object): string => {
		const target = path.join(folder, 'source', name);
		fs.mkdirSync(path.dirname(target), { recursive: true });
		fs.writeFileSync(target, JSON.stringify(content));
		return target;
	};
	const tree = (...urls: string[]) => ({ roots: { bar: { name: '', children: urls.map((url) => ({ name: 'imported', url })) } } });

	it('adds what is new, keeps what was there and goes on past a bad file', () => {
		const app = start();
		app.library({ bookmarks: [page('a', 'Mine')], folders: ['Empty'], search: 'mine' });
		app.history([{ url: 'https://a.example/', title: 'A', visits: 9, last: at }]);
		const visits = path.join(folder, 'source', 'History');
		fs.mkdirSync(path.dirname(visits), { recursive: true });
		const database = new DatabaseSync(visits);
		database.exec('CREATE TABLE urls (url TEXT, title TEXT, visit_count INTEGER, last_visit_time INTEGER, hidden INTEGER)');
		const webkit = (ms: number): bigint => BigInt(ms + 11_644_473_600_000) * 1000n;
		database.exec(
			`INSERT INTO urls VALUES ('https://a.example/', 'Older', 1, ${webkit(at - 1_000)}, 0), ('https://b.example/', 'B', 1, ${webkit(at)}, 0), ('chrome://settings', 'S', 1, ${webkit(at)}, 0)`
		);
		database.close();
		const broken = path.join(folder, 'source', 'places.sqlite');
		fs.writeFileSync(broken, `SQLite format 3\0${'x'.repeat(100)}`);
		const summary = app.importFiles(
			[
				file('Bookmarks', tree('https://a.example/', 'https://b.example/', 'javascript:alert(1)', 'https://b.example/')),
				visits,
				broken,
				path.join(folder, 'source', 'missing'),
				file('Preferences', { default_search_provider_data: { a: { url: 'https://find.example/?q={searchTerms}' } } }),
			],
			ALL
		);
		expect(summary).toEqual({
			bookmarks: 1,
			history: 1,
			search: 'https://find.example/?q=%s',
			errors: [expect.stringMatching(/^source.places\.sqlite: /), expect.stringMatching(/^source.missing: /)],
		});
		expect(app.library()).toEqual({
			bookmarks: [page('a', 'Mine'), { url: 'https://b.example/', title: 'imported' }],
			folders: ['Empty'],
			search: 'https://find.example/?q=%s',
		});
		expect(app.history()).toEqual([
			{ url: 'https://a.example/', title: 'A', visits: 9, last: at },
			{ url: 'https://b.example/', title: 'B', visits: 1, last: at },
		]);
		expect(stored('history.json')).toHaveLength(2);
	});

	it('leaves a search address that is no web page behind', () => {
		const app = start();
		app.library({ bookmarks: [], search: 'mine' });
		const summary = app.importFiles([file('Preferences', { default_search_provider_data: { a: { url: 'javascript:alert("{searchTerms}")' } } })], ALL);
		expect(summary).toEqual({ bookmarks: 0, history: 0, errors: [] });
		expect(app.library().search).toBe('mine');
	});
});

describe('bookmark folders', () => {
	const app = () => {
		const started = start();
		started.library({ bookmarks: [page('a', 'Work'), page('b', 'Work/Deep'), page('c', 'Workshop'), page('d')], folders: ['Work/Empty'], search: 's' });
		return started;
	};
	const places = (started: ReturnType<typeof start>) => started.library().bookmarks.map(({ title, folder: inside }) => [title, inside]);

	it('lists every folder with the ones above it', () => {
		expect(app().bookmarkFolders()).toEqual(['Work', 'Work/Deep', 'Work/Empty', 'Workshop']);
	});

	it('deletes a folder with all in it, and brings it back in place', () => {
		const started = app();
		started.deleteFolder('Work');
		expect(places(started)).toEqual([['c', 'Workshop'], ['d', undefined]]);
		expect(started.bookmarkFolders()).toEqual(['Workshop']);
		started.restoreBookmarks();
		expect(places(started)).toEqual([['a', 'Work'], ['b', 'Work/Deep'], ['c', 'Workshop'], ['d', undefined]]);
		expect(started.bookmarkFolders()).toContain('Work/Empty');
		started.deleteFolder('Workshop');
		started.restoreBookmarks();
		started.restoreBookmarks();
		expect(places(started)).toHaveLength(4);
	});

	it('does not double a bookmark that was added again before the undo', () => {
		const started = app();
		started.removeBookmarks(['https://a.example/']);
		started.library({ ...started.library(), bookmarks: [...started.library().bookmarks, page('a')] });
		started.restoreBookmarks();
		expect(started.library().bookmarks.filter(({ url }) => url === 'https://a.example/')).toEqual([page('a')]);
	});

	it('renames a folder with the ones inside it and no other', () => {
		const started = app();
		started.renameFolder('Work', 'Job/2026');
		expect(places(started)).toEqual([['a', 'Job-2026'], ['b', 'Job-2026/Deep'], ['c', 'Workshop'], ['d', undefined]]);
		expect(started.bookmarkFolders()).toContain('Job-2026/Empty');
		started.renameFolder('Job-2026/Deep', 'Deeper');
		expect(places(started)[1]).toEqual(['b', 'Job-2026/Deeper']);
		expect(() => started.renameFolder('Job-2026', 'Workshop')).toThrow(phrase('bookmarkFolderExists'));
		expect(() => started.addFolder('', '  ')).toThrow(phrase('bookmarkFolderName'));
		expect(() => started.addFolder('', 'Workshop')).toThrow(phrase('bookmarkFolderExists'));
		expect(started.addFolder('Workshop', 'New')).toBe('Workshop/New');
	});

	it('moves bookmarks into a folder and out of all', () => {
		const started = app();
		started.moveBookmarks(['https://a.example/', 'https://d.example/'], 'Workshop');
		started.moveBookmarks(['https://b.example/'], '');
		expect(places(started)).toEqual([['a', 'Workshop'], ['b', undefined], ['c', 'Workshop'], ['d', 'Workshop']]);
	});
});

describe('what was typed into forms', () => {
	const SITE = 'https://a.example';

	it('is offered per site and field, the last first and each once', () => {
		const app = start();
		app.rememberForm(SITE, [['city', 'Rome']]);
		app.rememberForm(SITE, [['city', 'Paris'], ['mail', 'sam@a.example']]);
		app.rememberForm(SITE, [['city', 'Rome']]);
		expect(app.formValues(SITE, 'city')).toEqual(['Rome', 'Paris']);
		expect(app.formValues(SITE, 'mail')).toEqual(['sam@a.example']);
		expect(app.formValues('https://b.example', 'city')).toEqual([]);
		app.forgetFormValue(SITE, 'city', 'Rome');
		expect(start().formValues(SITE, 'city')).toEqual(['Paris']);
	});

	it('never holds card numbers, bank accounts, tax codes or keys', () => {
		const app = start();
		app.rememberForm(SITE, [
			['card', '4111 1111 1111 1111'],
			['iban', 'IT60X0542811101000000123456'],
			['tax', 'RSSMRA85T10A562S'],
			['key', 'password: hunter22'],
			['city', 'Rome'],
		]);
		expect(Object.keys(stored('forms.json')[SITE])).toEqual(['city']);
	});

	it('takes any name a page gives a field', () => {
		const app = start();
		for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
			expect(app.formValues(SITE, name)).toEqual([]);
			app.rememberForm(SITE, [[name, 'value']]);
			app.rememberForm(SITE, [['city', 'Rome']]);
		}
		expect(app.formValues(SITE, 'constructor')).toEqual(['value']);
		expect(app.formValues(SITE, 'city')).toEqual(['Rome']);
	});

	it('is bounded, and a form with very many fields is left out', () => {
		const app = start();
		app.rememberForm(SITE, Array.from({ length: 41 }, (_, at) => [`f${at}`, 'x'] as const));
		expect(app.formValues(SITE, 'f0')).toEqual([]);
		for (let at = 0; at < 25; at += 1) app.rememberForm(SITE, [['city', `City ${at}`]]);
		expect(app.formValues(SITE, 'city')).toHaveLength(20);
		expect(app.formValues(SITE, 'city')[0]).toBe('City 24');
	});
});
