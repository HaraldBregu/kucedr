import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mockRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-shield-lists-'));
jest.mock('../../../../src/main/shared/resource_root', () => ({ resourceRoot: () => mockRoot }));

import { check } from '../../../../src/main/shield/check';
import { cosmetic } from '../../../../src/main/shield/cosmetic';
import { dangerous } from '../../../../src/main/shield/dangerous';
import { hosts } from '../../../../src/main/shield/hosts';
import { refuse } from '../../../../src/main/shield/refuse';
import { sinkhole } from '../../../../src/main/shield/sinkhole';
import { thirdParty } from '../../../../src/main/shield/third_party';
import { tracker } from '../../../../src/main/shield/tracker';

beforeAll(() => {
	const directory = path.join(mockRoot, 'resources/shield');
	fs.mkdirSync(directory, { recursive: true });
	const write = (name: string, lines: string[]): void => fs.writeFileSync(path.join(directory, name), lines.join('\r\n'));
	write('easyprivacy.txt', [
		'! comment',
		'||track.example^',
		'||third.example^$third-party',
		'||pixel.example^$image',
		'||noscript.example^$~script',
		'||odd.example^$domain=site.example',
		'||path.example/pixel^',
		'@@||good.track.example^',
	]);
	write('easylist.txt', [
		'||pop.example^$popup',
		'##.ad',
		'##.banner',
		'news.example,blog.example##.promo',
		'news.example#@#.banner',
		'sub.news.example#@#.promo',
		'##.evil{}body',
		'~shop.example##.skipped',
		'news.example#?#.extended',
		'news.example##+js(noop)',
	]);
	write('easylist-cookie.txt', ['##.cookie-wall']);
	write('urlhaus.txt', ['# malware', 'bad.example', 'Upper.example', '203.0.113.7', '']);
});

afterAll(() => fs.rmSync(mockRoot, { recursive: true, force: true }));

const page = 'https://site.example/page';

describe('trackers', () => {
	it('blocks a listed host and its subdomains for a page of another site', () => {
		expect(tracker('track.example', 'script', page)).toBe(true);
		expect(tracker('a.b.track.example', 'xhr', page)).toBe(true);
		expect(tracker('TRACK.example.', 'image', page)).toBe(true);
		expect(tracker('third.example', 'ping', page)).toBe(true);
		expect(tracker('nottrack.example', 'script', page)).toBe(false);
	});

	it('leaves a listed site alone on its own pages and when the user opens it', () => {
		expect(tracker('cdn.track.example', 'script', 'https://www.track.example/')).toBe(false);
		expect(tracker('track.example', 'mainFrame', page)).toBe(false);
	});

	it('goes by the kind of request a rule names', () => {
		expect(tracker('pixel.example', 'image', page)).toBe(true);
		expect(tracker('pixel.example', 'script', page)).toBe(false);
		expect(tracker('noscript.example', 'script', page)).toBe(false);
		expect(tracker('noscript.example', 'subFrame', page)).toBe(true);
		expect(tracker('pop.example', 'popup', page)).toBe(true);
		expect(tracker('pop.example', 'script', page)).toBe(false);
		expect(tracker('track.example', 'popup', page)).toBe(false);
	});

	it('lets an exception through and skips rules it cannot apply', () => {
		expect(tracker('good.track.example', 'script', page)).toBe(false);
		expect(tracker('odd.example', 'script', page)).toBe(false);
		expect(tracker('path.example', 'script', page)).toBe(false);
	});
});

describe('third parties', () => {
	it('keeps the tenants of a shared host apart', () => {
		expect(thirdParty('a.github.io', 'https://b.github.io/')).toBe(true);
		expect(thirdParty('api.shop.co.uk', 'https://www.shop.co.uk/')).toBe(false);
		expect(thirdParty('other.co.uk', 'https://www.shop.co.uk/')).toBe(true);
	});

	it('counts an unknown page as another site', () => {
		expect(thirdParty('shop.example', undefined)).toBe(true);
		expect(thirdParty('shop.example', 'about:blank')).toBe(true);
	});
});

describe('hidden page parts', () => {
	it('hides the general and the site parts, with the exceptions of the site', () => {
		const other = cosmetic('other.example');
		expect(other).toContain('.ad{display:none!important}');
		expect(other).toContain('.banner{');
		expect(other).toContain('.cookie-wall{');
		expect(other).not.toContain('.promo');
		const news = cosmetic('www.NEWS.example.');
		expect(news).toContain('.promo{');
		expect(news).toContain('.ad{');
		expect(news).not.toContain('.banner');
		expect(cosmetic('sub.news.example')).not.toContain('.promo');
	});

	it('takes no rule that could write its own styles or needs more than a selector', () => {
		const css = cosmetic('news.example');
		for (const part of ['body', 'skipped', 'extended', 'js(']) expect(css).not.toContain(part);
	});
});

describe('known malware sites', () => {
	it('refuses a listed host however its name is written', () => {
		for (const address of ['https://bad.example/x', 'https://BAD.example./', 'http://upper.example/', 'http://203.0.113.7/', 'http://[::ffff:203.0.113.7]/'])
			expect(() => refuse(new URL(address))).toThrow('known malware sites');
		expect(() => refuse(new URL('https://good.example/'))).not.toThrow();
		expect(() => check(new URL('https://bad.example/x'))).toThrow('known malware sites');
		expect(dangerous('notbad.example')).toBe(false);
	});

	it('sends listed names of the background browser nowhere', () => {
		const rules = sinkhole().split(', ');
		expect(rules).toEqual([
			'MAP bad.example ~NOTFOUND',
			'MAP bad.example. ~NOTFOUND',
			'MAP upper.example ~NOTFOUND',
			'MAP upper.example. ~NOTFOUND',
		]);
		expect(hosts().has('203.0.113.7')).toBe(true);
	});
});

it('stops with an error in place of opening pages without a malware or tracker list', () => {
	jest.isolateModules(() => {
		const directory = path.join(mockRoot, 'resources/shield');
		const saved = fs.readFileSync(path.join(directory, 'urlhaus.txt'));
		const rules = fs.readFileSync(path.join(directory, 'easyprivacy.txt'));
		const more = fs.readFileSync(path.join(directory, 'easylist.txt'));
		fs.writeFileSync(path.join(directory, 'urlhaus.txt'), '# nothing\n');
		fs.writeFileSync(path.join(directory, 'easyprivacy.txt'), '');
		fs.writeFileSync(path.join(directory, 'easylist.txt'), '');
		try {
			const fresh = jest.requireActual<typeof import('../../../../src/main/shield/dangerous')>('../../../../src/main/shield/dangerous');
			const other = jest.requireActual<typeof import('../../../../src/main/shield/tracker')>('../../../../src/main/shield/tracker');
			expect(() => fresh.dangerous('good.example')).toThrow('list is empty');
			expect(() => other.tracker('good.example', 'script', page)).toThrow('list is empty');
		} finally {
			fs.writeFileSync(path.join(directory, 'urlhaus.txt'), saved);
			fs.writeFileSync(path.join(directory, 'easyprivacy.txt'), rules);
			fs.writeFileSync(path.join(directory, 'easylist.txt'), more);
		}
	});
});
