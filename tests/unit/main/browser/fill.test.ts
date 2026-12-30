import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-fill-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;

import { BrowserChannels } from '../../../../src/shared/ipc_channels_definitions';
import { fillAddress } from '../../../../src/main/browser/address';
import { deleteAddress, listAddresses, saveAddress } from '../../../../src/main/browser/addresses';
import { fillLogin } from '../../../../src/main/browser/fill';
import { addLogins, clearLogins, listLogins, lockPasswords, setPrimary, unlockPrimary } from '../../../../src/main/browser/passwords';
import { fillOrUnlock } from '../../../../src/main/browser/unlock';
import { frameWorlds } from '../../../../src/main/agent/tools/web/browser/frames';
import { paneShown } from '../../../../src/main/agent/tools/web/browser/pane';
import { words } from '../../../../src/main/agent/tools/web/browser/words';
import { phrase } from '../../../../src/main/phrase';
import { closePages, openPage } from './page';

const SIGN_IN = '<form id="in"><input name="user"><input type="password" name="pass"></form>';

function saved(url: string, username = 'sam', password = 'correct horse'): string {
	addLogins([{ url, username, password }]);
	return listLogins().find((login) => login.url === url && login.username === username)!.id;
}

beforeEach(() => clearLogins());
afterEach(() => {
	paneShown.clear();
	closePages();
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('filling a saved login', () => {
	it('fills the name and the password of the sign-in form and marks the tab', async () => {
		const page = openPage(
			'https://a.example/login',
			`<form id="new"><input name="email"><input type="password" name="new" autocomplete="new-password"></form>${SIGN_IN}`
		);
		const id = saved('https://a.example/');
		page.field('#in [name=user]').value = 'someone else';
		page.tab.offer = { url: 'https://a.example', username: 'x', password: Buffer.from('typed'), update: false };
		const { password } = page.tab.offer;
		await expect(fillLogin(page.tab, id)).resolves.toBe(true);
		expect([page.field('#in [name=user]').value, page.field('#in [name=pass]').value]).toEqual(['sam', 'correct horse']);
		expect([page.field('#new [name=email]').value, page.field('#new [name=new]').value]).toEqual(['', '']);
		expect(page.tab.filled).toBe(true);
		expect(page.tab.offer).toBeUndefined();
		expect(password.equals(Buffer.alloc(5))).toBe(true);
		expect(listLogins()[0].lastUsed).toEqual(expect.any(Number));
		expect(page.document.querySelector('[data-agent-fill]')).toBeNull();
	});

	it('fills the form the user is in', async () => {
		const page = openPage('https://a.example/', `${SIGN_IN}<form id="other"><input name="login"><input type="password"></form>`);
		page.field('#other [name=login]').focus();
		await fillLogin(page.tab, saved('https://a.example/'));
		expect(page.field('#other [type=password]').value).toBe('correct horse');
		expect(page.field('#in [name=pass]').value).toBe('');
	});

	it('fills only the name on a page that asks for the password later', async () => {
		const page = openPage('https://a.example/', '<input name="q"><input type="email" name="identifier">');
		await expect(fillLogin(page.tab, saved('https://a.example/'))).resolves.toBe(true);
		expect(page.tab.filled).toBeUndefined();
		expect(page.field('[name=identifier]').value).toBe('sam');
		expect(page.field('[name=q]').value).toBe('');
		expect(page.scripts.join()).not.toContain('correct horse');
	});

	it('never fills a password field the user cannot see', async () => {
		const page = openPage('https://a.example/', '<div data-away><input name="user"><input type="password"></div>');
		await expect(fillLogin(page.tab, saved('https://a.example/'))).rejects.toThrow(phrase('passwordNoField'));
		expect(page.scripts.join()).not.toContain('correct horse');
	});

	it.each([
		['another site', 'https://a.example.evil.example/login'],
		['the site without encryption', 'http://a.example/login'],
		['another tenant of a shared host', 'https://b.github.io/'],
	])('does not hand the password to %s', async (_name, url) => {
		const page = openPage(url, SIGN_IN);
		const id = saved(url.includes('github') ? 'https://a.github.io/' : 'https://a.example/');
		await expect(fillLogin(page.tab, id)).rejects.toThrow(phrase('passwordOtherSite'));
		expect(page.scripts).toEqual([]);
	});

	it('stops when the tab moves to another site while it fills', async () => {
		const page = openPage('https://a.example/', SIGN_IN);
		page.field('[name=user]').addEventListener('input', () => page.at('https://evil.example/'));
		await expect(fillLogin(page.tab, saved('https://a.example/'))).rejects.toThrow(phrase('pageChanged'));
		expect(page.field('[name=pass]').value).toBe('');
		expect(page.scripts.join()).not.toContain('correct horse');
		expect(listLogins()[0].lastUsed).toBeUndefined();
	});

	it('writes nothing into a document that is not the one the tab reports', async () => {
		const page = openPage('https://evil.example/', SIGN_IN);
		page.at('https://a.example/');
		await expect(fillLogin(page.tab, saved('https://a.example/'))).rejects.toThrow(words().fillRefused);
		expect([page.field('[name=user]').value, page.field('[name=pass]').value]).toEqual(['', '']);
	});

	it('is refused where the assistant ran a script, in this tab or a window linked to it', async () => {
		const page = openPage('https://a.example/', SIGN_IN);
		const id = saved('https://a.example/');
		page.tab.scripted = true;
		await expect(fillLogin(page.tab, id)).rejects.toThrow(phrase('fillScripted'));
		page.tab.scripted = false;
		page.tab.family = new Set(['https://a.example']);
		await expect(fillLogin(page.tab, id)).rejects.toThrow(phrase('fillScripted'));
		page.tab.family = new Set(['https://b.example']);
		await expect(fillLogin(page.tab, id)).resolves.toBe(true);
	});

	it('says so when the page does not take the password', async () => {
		const page = openPage('https://a.example/', '<input name="user"><input type="password" readonly>');
		await expect(fillLogin(page.tab, saved('https://a.example/'))).rejects.toThrow(words().fillRefused);
		expect(listLogins()[0].lastUsed).toBeUndefined();
	});

	it('waits for the primary password and asks the window that shows the tab for it', async () => {
		const page = openPage('https://a.example/', SIGN_IN);
		const id = saved('https://a.example/');
		setPrimary('', 'open sesame', false);
		lockPasswords();
		await fillOrUnlock(page.tab, id);
		expect(page.tab.pendingFill).toEqual({ id, frame: undefined, asked: false });
		expect(page.sent).not.toHaveBeenCalled();
		paneShown.set(page.tab.host!.webContents, page.tab);
		await fillOrUnlock(page.tab, id);
		expect(page.tab.pendingFill).toEqual({ id, frame: undefined, asked: true });
		expect(page.sent).toHaveBeenCalledWith(BrowserChannels.passwordsLocked, 't1');
		expect(page.scripts).toEqual([]);
		unlockPrimary('open sesame');
		await fillOrUnlock(page.tab, id);
		expect(page.tab.pendingFill).toBeUndefined();
		expect(page.field('[name=pass]').value).toBe('correct horse');
		await expect(fillOrUnlock(page.tab, 'gone')).rejects.toThrow(phrase('passwordGone'));
	});
});

describe('a sign-in form inside a frame', () => {
	async function framed(top = 'https://shop.example/', inside = 'https://a.example/login') {
		const page = openPage(top, '<iframe></iframe>');
		const frame = openPage(inside, SIGN_IN);
		const state = { loader: 'one', url: inside };
		page.contents.debugger.sendCommand.mockImplementation((async (method: string, params: { expression: string }, session?: string) => {
			if (method === 'Page.getFrameTree')
				return session
					? { frameTree: { frame: { id: 'inner', url: state.url, loaderId: state.loader } } }
					: { frameTree: { frame: { id: 'top', url: top, loaderId: 'top' } } };
			if (method === 'Page.createIsolatedWorld') return { executionContextId: 7 };
			return { result: { value: await frame.contents.executeJavaScript(params.expression) } };
		}) as never);
		page.tab.frameSessions = new Set(['s1']);
		return { page, frame, state, worlds: await frameWorlds(page.tab) };
	}

	it('is filled with the login of the site in the frame, not of the page around it', async () => {
		const { page, frame, worlds } = await framed();
		const id = saved('https://a.example/');
		const outer = saved('https://shop.example/', 'shopper', 'outer secret');
		await expect(fillLogin(page.tab, outer, worlds[0])).rejects.toThrow(phrase('passwordOtherSite'));
		expect(frame.scripts).toEqual([]);
		await expect(fillLogin(page.tab, id, worlds[0])).resolves.toBe(true);
		expect(frame.field('[name=pass]').value).toBe('correct horse');
		expect(page.scripts).toEqual([]);
		expect(page.tab.filled).toBe(true);
	});

	it('is left alone when the frame loaded another page since', async () => {
		const { page, frame, state, worlds } = await framed();
		Object.assign(state, { loader: 'two', url: 'https://evil.example/' });
		page.tab.frameList = undefined;
		await expect(fillLogin(page.tab, saved('https://a.example/'), worlds[0])).rejects.toThrow(phrase('pageChanged'));
		expect(frame.scripts.join()).not.toContain('correct horse');
	});

	it('is not looked for on a page without encryption, nor in a frame without it', async () => {
		expect((await framed()).worlds).toHaveLength(1);
		expect((await framed('http://shop.example/')).worlds).toEqual([]);
		expect((await framed('https://shop.example/', 'http://a.example/')).worlds).toEqual([]);
	});
});

describe('filling a saved address', () => {
	const FORM = `<form id="ship">
		<label for="n">First name</label><input id="n">
		<input name="surname"><input name="email" value="typed@a.example">
		<textarea name="street-address"></textarea>
		<input autocomplete="shipping postal-code"><input name="city" readonly><input name="phone" data-away>
		<select name="country"><option value="">-</option><option value="it">Italy</option><option value="fr">France</option></select>
		<input name="card" autocomplete="cc-number"><input name="notes">
	</form><form id="bill"><input name="zip"></form>`;

	function address(): string {
		for (const { id } of listAddresses()) deleteAddress(id);
		saveAddress(null, {
			name: 'Ada Maria Rossi',
			email: 'ada@a.example',
			tel: '+39 333 1234567',
			street: 'Via "Roma" 1',
			city: 'Milano',
			postal: '20100',
			country: 'ITALY',
		});
		return listAddresses()[0].id;
	}

	it('fills the visible empty fields of the form the user is in, by what each asks for', async () => {
		const page = openPage('https://a.example/', FORM);
		page.field('#n').focus();
		await fillAddress(page.tab, address());
		const values = [...page.document.querySelectorAll<HTMLInputElement>('#ship input, #ship textarea, #ship select')].map(({ value }) => value);
		expect(values).toEqual(['Ada', 'Maria Rossi', 'typed@a.example', 'Via "Roma" 1', '20100', '', '', 'it', '', '']);
		expect(page.field('#bill [name=zip]').value).toBe('');
		expect(page.document.activeElement).toBe(page.field('#n'));
		expect(page.document.querySelector('[data-agent-address]')).toBeNull();
	});

	it('replaces what the field the user is in holds', async () => {
		const page = openPage('https://a.example/', FORM);
		page.field('[name=email]').focus();
		await fillAddress(page.tab, address());
		expect(page.field('[name=email]').value).toBe('ada@a.example');
	});

	it('stays off pages without encryption', async () => {
		const page = openPage('http://a.example/', FORM);
		await expect(fillAddress(page.tab, address())).rejects.toThrow(phrase('addressSecureOnly'));
		expect(page.scripts).toEqual([]);
		await expect(fillAddress(page.tab, 'gone')).rejects.toThrow(phrase('addressGone'));
	});

	it('stops when the tab moves to another site while it fills', async () => {
		const page = openPage('https://a.example/', FORM);
		page.field('#n').addEventListener('input', () => page.at('https://a.example.evil.example/'));
		await expect(fillAddress(page.tab, address())).rejects.toThrow(phrase('pageChanged'));
		expect(page.field('[name=surname]').value).toBe('');
	});
});

describe('saved addresses', () => {
	it('keep only filled fields, and change or go by their id', () => {
		for (const { id } of listAddresses()) deleteAddress(id);
		expect(() => saveAddress(null, { name: '  ' })).toThrow(phrase('addressEmpty'));
		saveAddress(null, { name: ' Ada ', city: '' });
		const [first] = listAddresses();
		expect(first).toEqual({ id: expect.any(String), name: 'Ada' });
		saveAddress(first.id, { city: 'Rome' });
		expect(listAddresses()).toEqual([{ id: first.id, city: 'Rome' }]);
		expect(() => saveAddress('gone', { city: 'Rome' })).toThrow(phrase('addressGone'));
		deleteAddress(first.id);
		expect(listAddresses()).toEqual([]);
	});
});
