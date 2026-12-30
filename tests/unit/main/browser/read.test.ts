import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bookmarksHtml } from '../../../../src/main/browser/html';
import { readData } from '../../../../src/main/browser/read';

const ALL = { bookmarks: true, history: true, settings: true };
let folder: string;

beforeEach(() => {
	folder = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-read-'));
});
afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

function write(name: string, content: string | object): string {
	const file = path.join(folder, name);
	fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
	return file;
}

function database(name: string, ...statements: string[]): string {
	const file = path.join(folder, name);
	const open = new DatabaseSync(file);
	for (const statement of statements) open.exec(statement);
	open.close();
	return file;
}

const at = Date.UTC(2026, 0, 2, 3, 4, 5);

describe('history databases', () => {
	it('reads the history of Chrome, newest first and without hidden pages', () => {
		const webkit = (ms: number): bigint => BigInt(ms + 11_644_473_600_000) * 1000n;
		const file = database(
			'History',
			'CREATE TABLE urls (url TEXT, title TEXT, visit_count INTEGER, last_visit_time INTEGER, hidden INTEGER)',
			`INSERT INTO urls VALUES ('https://old.example/', 'Old', 2, ${webkit(at - 5_000)}, 0), ('https://new.example/', 'New', 7, ${webkit(at)}, 0), ('https://frame.example/', '', 1, ${webkit(at)}, 1)`
		);
		expect(readData(file, ALL)).toEqual({
			history: [
				{ url: 'https://new.example/', title: 'New', visits: 7, last: at },
				{ url: 'https://old.example/', title: 'Old', visits: 2, last: at - 5_000 },
			],
		});
		expect(readData(file, { ...ALL, history: false })).toEqual({});
	});

	it('reads the history and bookmarks of Firefox', () => {
		const file = database(
			'places.sqlite',
			'CREATE TABLE moz_places (id INTEGER, url TEXT, title TEXT, visit_count INTEGER, last_visit_date INTEGER, hidden INTEGER)',
			'CREATE TABLE moz_bookmarks (type INTEGER, fk INTEGER, title TEXT)',
			`INSERT INTO moz_places VALUES (1, 'https://a.example/', 'Page', 3, ${at * 1000}, 0), (2, 'https://b.example/', NULL, 0, NULL, 0)`,
			`INSERT INTO moz_bookmarks VALUES (1, 1, 'My name'), (1, 2, NULL), (2, NULL, 'Folder')`
		);
		expect(readData(file, ALL)).toEqual({
			history: [{ url: 'https://a.example/', title: 'Page', visits: 3, last: at }],
			bookmarks: [
				{ url: 'https://a.example/', title: 'My name' },
				{ url: 'https://b.example/', title: '' },
			],
		});
	});

	it('reads the history of Safari', () => {
		const file = database(
			'History.db',
			'CREATE TABLE history_items (id INTEGER, url TEXT, visit_count INTEGER)',
			'CREATE TABLE history_visits (history_item INTEGER, title TEXT, visit_time REAL)',
			"INSERT INTO history_items VALUES (1, 'https://a.example/', 2)",
			`INSERT INTO history_visits VALUES (1, 'Earlier', ${(at - 9_000 - 978_307_200_000) / 1000}), (1, 'Latest', ${(at - 978_307_200_000) / 1000})`
		);
		expect(readData(file, ALL).history).toEqual([{ url: 'https://a.example/', title: 'Latest', visits: 2, last: at }]);
	});

	it('reads pages still waiting in the write-ahead log and leaves the browser files as they were', () => {
		const file = path.join(folder, 'History');
		const open = new DatabaseSync(file);
		open.exec('PRAGMA journal_mode = WAL');
		open.exec('CREATE TABLE urls (url TEXT, title TEXT, visit_count INTEGER, last_visit_time INTEGER, hidden INTEGER)');
		open.exec("INSERT INTO urls VALUES ('https://a.example/', 'A', 1, 0, 0)");
		const before = fs.readFileSync(file);
		const temporary = path.join(folder, 'temporary');
		fs.mkdirSync(temporary);
		const place = jest.spyOn(os, 'tmpdir').mockReturnValue(temporary);
		try {
			expect(readData(file, ALL).history).toHaveLength(1);
			expect(place).toHaveBeenCalled();
			expect(fs.readFileSync(file)).toEqual(before);
			expect(fs.readdirSync(temporary)).toEqual([]);
		} finally {
			place.mockRestore();
			open.close();
		}
	});

	it('takes nothing from a database of another program and fails on a damaged one', () => {
		expect(readData(database('other.sqlite', 'CREATE TABLE notes (text TEXT)'), ALL)).toEqual({});
		expect(() => readData(write('broken', `SQLite format 3\0${'x'.repeat(200)}`), ALL)).toThrow();
	});
});

describe('bookmark files', () => {
	it('reads the bookmark tree of Chrome with its folders', () => {
		const file = write('Bookmarks', {
			roots: {
				bookmark_bar: {
					type: 'folder',
					name: 'Bar',
					children: [
						{ type: 'url', name: 'A', url: 'https://a.example/' },
						{ type: 'folder', name: 'Work/2026', children: [{ type: 'url', name: 'B', url: 'https://b.example/' }] },
					],
				},
				other: { type: 'folder', name: 'Other', children: [] },
			},
		});
		expect(readData(file, ALL).bookmarks).toEqual([
			{ url: 'https://a.example/', title: 'A', folder: 'Bar' },
			{ url: 'https://b.example/', title: 'B', folder: 'Bar/Work-2026' },
		]);
		expect(readData(file, { ...ALL, bookmarks: false })).toEqual({});
	});

	it('reads a Firefox backup', () => {
		const file = write('bookmarks.json', {
			title: '',
			children: [{ title: 'Menu', children: [{ title: 'A', uri: 'https://a.example/' }] }],
		});
		expect(readData(file, ALL).bookmarks).toEqual([{ url: 'https://a.example/', title: 'A', folder: 'Menu' }]);
	});

	it('reads the page every browser exports, with nested folders and escaped text', () => {
		const file = write(
			'bookmarks.html',
			[
				'<!DOCTYPE NETSCAPE-Bookmark-file-1>',
				'<H1>Bookmarks</H1>',
				'<DL><p>',
				'<DT><H3 ADD_DATE="1">Work &amp; more</H3>',
				'<DL><p>',
				'<DT><A HREF="https://a.example/?x=1&amp;y=2" ICON="data:,">A &lt;b&gt;</A>',
				'<DT><H3>Deep</H3>',
				'<DL><p><DT><A HREF="https://b.example/"><b>B</b></A></DL><p>',
				'</DL><p>',
				'<DT><A HREF="https://c.example/">C</A>',
				'</DL><p>',
			].join('\n')
		);
		expect(readData(file, ALL).bookmarks).toEqual([
			{ url: 'https://a.example/?x=1&y=2', title: 'A <b>', folder: 'Work & more' },
			{ url: 'https://b.example/', title: 'B', folder: 'Work & more/Deep' },
			{ url: 'https://c.example/', title: 'C' },
		]);
	});

	it('brings back what it exported', () => {
		const bookmarks = [
			{ url: 'https://a.example/?q="x"&y=<1>', title: `Tom's "page" <1>` },
			{ url: 'https://b.example/', title: 'B', folder: 'Work' },
			{ url: 'https://c.example/', title: 'C', folder: 'Work/Deep & wide' },
			{ url: 'https://d.example/', title: 'D', folder: 'Workshop' },
		];
		const html = bookmarksHtml(bookmarks, ['Empty', 'Work', 'Work/Deep & wide', 'Workshop']);
		expect(html).toContain('<H3>Empty</H3>');
		const read = readData(write('out.html', html), ALL).bookmarks!;
		expect([...read].sort((a, b) => a.url.localeCompare(b.url))).toEqual(bookmarks);
	});
});

describe('the search engine of another browser', () => {
	const search = (url: string): string | undefined =>
		readData(write('Preferences', { default_search_provider_data: { mirrored: null, template_url_data: { url } } }), ALL).search;

	it.each([
		['{google:baseURL}search?q={searchTerms}', 'https://www.google.com/search?q=%s'],
		['https://duckduckgo.com/?q={searchTerms}&t=chrome', 'https://duckduckgo.com/?q=%s&t=chrome'],
		['https://search.yahoo.com/search?ei={inputEncoding}&fr=crmas&p={searchTerms}', 'https://search.yahoo.com/search?fr=crmas&p=%s'],
		['https://www.baidu.com/s?ie={inputEncoding}&wd={searchTerms}', 'https://www.baidu.com/s?wd=%s'],
		['https://search.naver.com/search.naver?ie={inputEncoding}&query={searchTerms}', 'https://search.naver.com/search.naver?query=%s'],
	])('turns %s into an address with a place for the words', (template, address) => {
		expect(search(template)).toBe(address);
	});

	it('ignores one without a place for the words', () => {
		expect(search('https://search.example/')).toBeUndefined();
	});
});

it.each([
	['plain text', 'hello'],
	['JSON cut short', '{"roots": {'],
	['a list', '[1,2]'],
	['another web page', '<!DOCTYPE html><a href="https://a.example/">A</a>'],
	['nothing', ''],
])('takes nothing from a file with %s', (_name, content) => {
	expect(readData(write('file', content), ALL)).toEqual({});
});
