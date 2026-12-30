import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

jest.mock('electron', () => ({ dialog: { showOpenDialog: jest.fn() }, session: {} }));

import { dialog } from 'electron';
import { discover } from '../../../../src/main/browser/discover';
import { profileFiles } from '../../../../src/main/browser/files';
import { label } from '../../../../src/main/browser/label';
import { pickFiles } from '../../../../src/main/browser/pick';
import { dataRoots } from '../../../../src/main/browser/roots';
import { browserSources, foundApps, foundProfiles } from '../../../../src/main/browser/sources';

const platform = process.platform;
const at = (name: NodeJS.Platform): void => void Object.defineProperty(process, 'platform', { value: name });
const config = process.env.XDG_CONFIG_HOME;
let home: string;

const file = (name: string, content: string | object = '{}'): string => {
	const target = path.join(home, name);
	fs.mkdirSync(path.dirname(target), { recursive: true });
	fs.writeFileSync(target, typeof content === 'string' ? content : JSON.stringify(content));
	return target;
};
const tree = (url: string) => ({ roots: { bar: { type: 'folder', name: '', children: [{ type: 'url', name: 'A', url }] } } });

beforeEach(() => {
	home = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-sources-'));
	jest.spyOn(os, 'homedir').mockReturnValue(home);
	delete process.env.XDG_CONFIG_HOME;
	at('linux');
});
afterEach(() => {
	jest.restoreAllMocks();
	at(platform);
	if (config !== undefined) process.env.XDG_CONFIG_HOME = config;
	fs.rmSync(home, { recursive: true, force: true });
});

describe('finding other browsers', () => {
	it('lists each used profile with the name of its application and of the profile', async () => {
		file('.config/google-chrome/Local State');
		file('.config/google-chrome/Default/Bookmarks', tree('https://a.example/'));
		file('.config/google-chrome/Default/Preferences', { profile: { name: 'Sam' }, account_info: [{ email: 'sam@a.example' }] });
		file('.config/google-chrome/Default/Cookies', '');
		file('.config/google-chrome/Profile 1/Bookmarks', { roots: {} });
		file('.config/google-chrome/Crashpad/settings.dat', '');
		const firefox = path.join(home, '.mozilla/firefox/abcd1234.default-release');
		fs.mkdirSync(firefox, { recursive: true });
		const places = new DatabaseSync(path.join(firefox, 'places.sqlite'));
		places.exec('CREATE TABLE moz_places (id INTEGER, url TEXT, title TEXT, visit_count INTEGER, last_visit_date INTEGER, hidden INTEGER)');
		places.exec("INSERT INTO moz_places VALUES (1, 'https://b.example/', 'B', 1, 1, 0)");
		places.close();
		fs.utimesSync(path.join(firefox, 'places.sqlite'), new Date(1_000), new Date(1_000));
		const sources = await browserSources();
		expect(sources).toEqual([
			{
				id: expect.stringMatching(/^[0-9a-f]{16}$/),
				app: 'Google Chrome',
				profile: 'Sam · sam@a.example',
				folder: path.join('google-chrome', 'Default'),
				kinds: ['bookmarks'],
				used: expect.any(Number),
				signIns: true,
			},
			expect.objectContaining({ app: 'Firefox', profile: 'default-release', kinds: ['bookmarks', 'history'] }),
		]);
		expect(foundProfiles.get(sources[0].id)).toBe(path.join(home, '.config/google-chrome/Default'));
		expect(foundApps.get(sources[0].id)).toBe('Google Chrome');
	});

	it('opens nothing on a Mac until the user asks for it, and names the ones it may not open', async () => {
		at('darwin');
		const support = path.join(home, 'Library/Application Support');
		file('Library/Application Support/Google/Chrome/Local State');
		file('Library/Application Support/Google/Chrome/Default/Bookmarks', tree('https://a.example/'));
		const chrome = path.join(support, 'Google/Chrome');
		const closed = { id: chrome, app: 'Chrome', profile: '', folder: path.join('Google', 'Chrome'), kinds: [], used: 0, closed: true };
		const open = fs.promises.readdir;
		const read = jest.spyOn(fs.promises, 'readdir');
		await expect(browserSources(false)).resolves.toEqual([closed]);
		const opened = read.mock.calls.map(([directory]) => String(directory));
		expect(opened).toContain(support);
		expect(opened).not.toContain(chrome);
		const found = await browserSources();
		expect(found).toEqual([expect.objectContaining({ app: 'Chrome', folder: path.join('Google', 'Chrome', 'Default') })]);
		read.mockImplementation(((directory: string, ...rest: never[]) =>
			String(directory).startsWith(chrome) ? Promise.reject(new Error('EPERM')) : (open as (...args: unknown[]) => unknown)(directory, ...rest)) as never);
		await expect(browserSources()).resolves.toEqual([closed]);
	});

	it('stays out of folders the system guards and of ones too deep', async () => {
		file('com.apple.sharedfilelist/places.sqlite', '');
		file('AddressBook/places.sqlite', '');
		file('a/b/c/places.sqlite', '');
		await expect(discover(home, 3)).resolves.toEqual([path.join(home, 'a/b/c')]);
		await expect(discover(home, 2)).resolves.toEqual([]);
		await expect(discover(path.join(home, 'missing'), 3)).resolves.toEqual([]);
	});
});

it('uses a backup of the bookmarks only when the live file is gone', () => {
	const want = { bookmarks: true, history: true, settings: false };
	file('p/Bookmarks.bak');
	expect(profileFiles(path.join(home, 'p'), want)).toEqual([path.join(home, 'p/Bookmarks.bak')]);
	file('p/Bookmarks');
	file('p/Preferences');
	fs.mkdirSync(path.join(home, 'p/History'));
	expect(profileFiles(path.join(home, 'p'), want)).toEqual([path.join(home, 'p/Bookmarks')]);
	expect(profileFiles(path.join(home, 'p'), { bookmarks: false, history: false, settings: true })).toEqual([path.join(home, 'p/Preferences')]);
});

it('reads names from the folders when the browser saved none', () => {
	const root = path.join(home, 'data');
	expect(label(root, path.join(root, 'BraveSoftware/Brave-Browser/User Data/Profile 2'))).toEqual({ app: 'Brave Browser', profile: 'Profile 2' });
	expect(label(root, path.join(root, 'net.waterfox.waterfox'))).toEqual({ app: 'Waterfox', profile: '' });
	expect(label(root, path.join(root, '.zen/Profiles/x1y2z3a4.Default (release)'))).toEqual({ app: 'Zen', profile: 'Default (release)' });
});

it('looks where each system keeps the data of applications', () => {
	fs.mkdirSync(path.join(home, '.mozilla'));
	fs.mkdirSync(path.join(home, '.cache'));
	fs.mkdirSync(path.join(home, 'Documents'));
	expect(dataRoots()).toEqual([path.join(home, '.config'), path.join(home, '.mozilla')]);
	process.env.XDG_CONFIG_HOME = path.join(home, 'elsewhere');
	expect(dataRoots()[0]).toBe(path.join(home, 'elsewhere'));
	at('darwin');
	expect(dataRoots()).toEqual([path.join(home, 'Library/Application Support')]);
});

describe('pointing at a folder or files', () => {
	const want = { bookmarks: true, history: true, settings: true, folder: true };
	const choose = (...filePaths: string[]): void =>
		void jest.mocked(dialog.showOpenDialog).mockResolvedValue({ canceled: filePaths.length === 0, filePaths } as never);

	it('takes the profiles inside, else the files of the folder', async () => {
		const bookmarks = file('browser/Default/Bookmarks', tree('https://a.example/'));
		file('browser/Local State');
		const loose = file('exports/favourites.html', '');
		choose(path.join(home, 'browser'), path.join(home, 'exports'), loose);
		await expect(pickFiles(null, want)).resolves.toEqual([bookmarks, loose, loose]);
	});

	it('answers nothing when the user closes the dialog', async () => {
		choose();
		await expect(pickFiles(null, want)).resolves.toBeNull();
	});
});
