import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dialog } from 'electron';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-autofill-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;

import { BrowserChannels } from '../../../../src/shared/ipc_channels_definitions';
import { pollAutofill, resetAutofill } from '../../../../src/main/agent/tools/web/browser/autofill';
import { answerOffer, readCapture } from '../../../../src/main/agent/tools/web/browser/capture';
import { dismissAutofill } from '../../../../src/main/agent/tools/web/browser/dismiss';
import { acting } from '../../../../src/main/agent/tools/web/browser/pane';
import { deleteAddress, listAddresses, saveAddress } from '../../../../src/main/browser/addresses';
import { formValues, rememberForm } from '../../../../src/main/browser/forms';
import { addLogins, clearLogins, listLogins, lockPasswords, neverSites, secretFor, setPrimary } from '../../../../src/main/browser/passwords';
import { closePages, openPage } from './page';

type Page = ReturnType<typeof openPage>;

const SIGN_IN = '<form id="in"><input name="user"><input type="password" name="pass"><button type="submit">Go</button></form>';
const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));
const list = (page: Page) => (page.window as unknown as { __kucedrAutofill: { items: { label: string; detail?: string }[]; open: boolean } }).__kucedrAutofill;
const labels = (page: Page): string[] => list(page).items.map(({ label }) => label);

async function ready(url: string, html: string): Promise<Page> {
	const page = openPage(url, html);
	await pollAutofill(page.tab);
	await settled();
	return page;
}

async function captured(page: Page): Promise<void> {
	await settled();
	for (const line of page.lines.splice(0)) expect(readCapture(page.tab, line)).toBe(true);
	await settled();
}

beforeEach(() => {
	clearLogins();
	acting.clear();
	for (const { id } of listAddresses()) deleteAddress(id);
});
afterEach(closePages);
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('the list of saved logins under a field', () => {
	beforeEach(() => {
		addLogins([
			{ url: 'https://a.example/', username: 'sam', password: 'correct horse' },
			{ url: 'https://www.a.example/', username: 'jo', password: 'battery staple' },
			{ url: 'https://b.example/', username: 'other', password: 'x' },
		]);
	});

	it('shows the logins of the site, and gives the page neither passwords nor ids', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		page.field('[name=user]').focus();
		await pollAutofill(page.tab);
		expect(list(page).items).toEqual([
			{ label: 'sam', detail: 'a.example' },
			{ label: 'jo', detail: expect.stringContaining('www.a.example') },
		]);
		const code = page.scripts.join('\n');
		for (const text of ['correct horse', 'battery staple', ...listLogins().map(({ id }) => id)]) expect(code).not.toContain(text);
	});

	it('fills the one the user picks with the keyboard', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		page.field('[name=user]').focus();
		await pollAutofill(page.tab);
		page.stand();
		page.press('ArrowDown');
		page.press('ArrowDown');
		page.press('Enter');
		await pollAutofill(page.tab);
		expect([page.field('[name=user]').value, page.field('[name=pass]').value]).toEqual(['jo', 'battery staple']);
		await captured(page);
		expect(page.tab.offer).toBeUndefined();
	});

	it('takes no pick from a key the page made up', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		page.field('[name=user]').focus();
		await pollAutofill(page.tab);
		page.stand();
		for (const key of ['ArrowDown', 'Enter'])
			page.field('[name=user]').dispatchEvent(new page.window.KeyboardEvent('keydown', { key, bubbles: true }));
		await pollAutofill(page.tab);
		expect(page.field('[name=pass]').value).toBe('');
	});

	it('counts a pick only after it stood in plain sight in one place for a moment', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		const user = page.field('[name=user]');
		user.focus();
		await pollAutofill(page.tab);
		const picked = async (): Promise<string> => {
			page.press('Enter');
			await pollAutofill(page.tab);
			return page.field('[name=pass]').value;
		};
		page.press('ArrowDown');
		expect(await picked()).toBe('');
		page.look(true);
		expect(await picked()).toBe('');
		page.wait(1000);
		page.look(false);
		page.wait(1000);
		expect(await picked()).toBe('');
		page.look(true, 40);
		page.wait(1000);
		expect(await picked()).toBe('');
		page.stand();
		user.getBoundingClientRect = () => ({ left: 90, top: 50, right: 110, bottom: 70, width: 20, height: 20 }) as DOMRect;
		page.fire(user, 'scroll');
		expect(await picked()).toBe('');
		expect(list(page).open).toBe(true);
		page.wait(1000);
		expect(await picked()).toBe('correct horse');
	});

	it('still takes a pick after the page was zoomed while it stood there', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		page.field('[name=user]').focus();
		await pollAutofill(page.tab);
		page.stand();
		page.zoom(2);
		page.wait(1000);
		page.press('ArrowDown');
		page.press('Enter');
		await pollAutofill(page.tab);
		expect(page.field('[name=pass]').value).toBe('correct horse');
	});

	it('goes with its field, so a pick never lands in another one', async () => {
		const page = await ready('https://a.example/', `${SIGN_IN}<form><input name="note"></form>`);
		page.field('[name=user]').focus();
		await pollAutofill(page.tab);
		page.stand();
		page.field('[name=note]').focus();
		expect(labels(page)).toEqual([]);
		page.press('ArrowDown');
		page.press('Enter');
		expect(page.field('[name=note]').value).toBe('');
	});

	it('is narrowed by what the user types', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		page.field('[name=user]').focus();
		await pollAutofill(page.tab);
		page.type('J');
		expect(labels(page)).toEqual(['jo']);
		page.type('zz');
		expect(list(page).open).toBe(false);
	});

	it('opens the settings from its last row', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		page.field('[name=user]').focus();
		await pollAutofill(page.tab);
		page.stand();
		page.press('ArrowUp');
		page.press('Enter');
		await pollAutofill(page.tab);
		expect(page.sent).toHaveBeenCalledWith(BrowserChannels.managePasswords, null);
		expect(page.field('[name=pass]').value).toBe('');
	});

	it.each([
		['on a page without encryption', 'http://a.example/', SIGN_IN, '[name=user]'],
		['on another site', 'https://c.example/', SIGN_IN, '[name=user]'],
		['under a search box', 'https://a.example/', '<input name="q">', '[name=q]'],
		['under a newsletter form with more fields', 'https://a.example/', '<form><input name="email"><input name="city"></form>', '[name=email]'],
	])('stays away %s', async (_name, url, html, field) => {
		const page = await ready(url, html);
		page.field(field).focus();
		await pollAutofill(page.tab);
		expect(labels(page)).toEqual([]);
	});

	it('neither opens nor answers while the assistant works in the tab', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		page.field('[name=user]').focus();
		await pollAutofill(page.tab);
		page.stand();
		page.press('ArrowDown');
		page.press('Enter');
		acting.set('chat', 1);
		await dismissAutofill(page.tab);
		await pollAutofill(page.tab);
		acting.clear();
		await pollAutofill(page.tab);
		expect(page.field('[name=pass]').value).toBe('');
		page.field('[name=pass]').focus();
		acting.set('chat', 1);
		await pollAutofill(page.tab);
		expect(labels(page)).toEqual([]);
	});

	it('has nothing to fill after the page changed', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		page.field('[name=user]').focus();
		await pollAutofill(page.tab);
		page.stand();
		page.press('ArrowDown');
		page.press('Enter');
		resetAutofill(page.tab);
		await pollAutofill(page.tab);
		expect(page.field('[name=pass]').value).toBe('');
	});
});

describe('a list inside a frame', () => {
	async function picked(html: string, field: string) {
		const page = openPage('https://shop.example/', '<iframe></iframe>');
		const frame = openPage('https://a.example/', html);
		page.contents.debugger.sendCommand.mockImplementation((async (method: string, params: { expression: string }, session?: string) => {
			if (method === 'Page.getFrameTree') return { frameTree: { frame: session ? { id: 'inner', url: 'https://a.example/', loaderId: 'l1' } : { id: 'top', url: 'https://shop.example/', loaderId: 'top' } } };
			if (method === 'Page.createIsolatedWorld') return { executionContextId: 1 };
			return { result: { value: await frame.contents.executeJavaScript(params.expression) } };
		}) as never);
		page.tab.frameSessions = new Set(['s1']);
		page.field('iframe').focus();
		await pollAutofill(page.tab);
		frame.field(field).focus();
		await pollAutofill(page.tab);
		frame.stand();
		frame.press('ArrowDown');
		frame.press('Enter');
		await pollAutofill(page.tab);
		return frame;
	}

	beforeEach(() => {
		addLogins([{ url: 'https://a.example/', username: 'sam', password: 'correct horse' }]);
		saveAddress(null, { name: 'Ada Rossi', city: 'Milano', street: 'Via Roma 1' });
	});

	it.each([
		['login', SIGN_IN, '[name=user]', '[name=pass]', 'correct horse', 'Fill in your saved login at a.example?'],
		['address', '<form><input name="city"></form>', '[name=city]', '[name=city]', 'Milano', 'Fill in your address at a.example?'],
	])('fills a %s only after a yes outside the page', async (_name, html, field, target, value, message) => {
		const ask = jest.mocked(dialog.showMessageBox);
		expect((await picked(html, field)).field(target).value).toBe('');
		expect(ask.mock.calls).toEqual([[expect.anything(), expect.objectContaining({ message, detail: expect.stringContaining('shop.example'), defaultId: 0, cancelId: 0 })]]);
		ask.mockResolvedValueOnce({ response: 1, checkboxChecked: false });
		expect((await picked(html, field)).field(target).value).toBe(value);
	});
});

describe('noticing a sign-in', () => {
	function signIn(page: Page, password = 'typed secret'): void {
		page.field('[name=user]').focus();
		page.type('sam');
		page.field('[name=pass]').focus();
		page.type(password);
	}

	it('offers to save what the user typed, and saves it only when told to', async () => {
		const page = await ready('https://a.example/login', SIGN_IN);
		signIn(page);
		page.submit('#in');
		await settled();
		expect(page.lines.join()).not.toContain('typed secret');
		await captured(page);
		expect(page.tab.offer).toEqual({ url: 'https://a.example', username: 'sam', password: Buffer.from('typed secret'), update: false });
		expect(listLogins()).toEqual([]);
		answerOffer(page.tab, 'save');
		expect(page.tab.offer).toBeUndefined();
		expect(secretFor(listLogins()[0].id)?.password.toString()).toBe('typed secret');
		page.submit('#in');
		await captured(page);
		expect(page.tab.offer).toBeUndefined();
		signIn(page, 'changed secret');
		page.submit('#in');
		await captured(page);
		expect(page.tab.offer).toMatchObject({ update: true });
	});

	it('asks no more on a site the user excluded', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		signIn(page);
		page.press('Enter');
		await captured(page);
		const { password } = page.tab.offer!;
		answerOffer(page.tab, 'never');
		expect(password.equals(Buffer.alloc(password.length))).toBe(true);
		expect(neverSites()).toEqual(['a.example']);
		page.submit('#in');
		await captured(page);
		expect(page.tab.offer).toBeUndefined();
		expect(listLogins()).toEqual([]);
	});

	it('does not offer a password the page wrote, or a form the page sent', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		page.field('[name=pass]').value = 'from the page';
		page.submit('#in');
		await captured(page);
		expect(page.tab.offer).toBeUndefined();
		signIn(page);
		page.field('[name=pass]').value = 'swapped by the page';
		page.submit('#in');
		page.type('typed secret', page.field('[name=pass]'));
		page.field('#in').dispatchEvent(new page.window.Event('submit', { bubbles: true }));
		await captured(page);
		expect(page.tab.offer).toBeUndefined();
	});

	it('takes a line only from its own script, and never shows one in the log of the tab', () => {
		const page = openPage('https://a.example/', SIGN_IN);
		expect(readCapture(page.tab, 'hello')).toBe(false);
		page.tab.captureKey = Buffer.alloc(32, 1);
		for (const line of ['kucedr-capture:', 'kucedr-capture:AAAA.BBBB', `kucedr-capture:${Buffer.from('{"o":"https://a.example","u":"x","p":"y"}').toString('base64')}`])
			expect(readCapture(page.tab, line)).toBe(true);
		expect(page.tab.offer).toBeUndefined();
	});

	it('notices nothing while the assistant types', async () => {
		const page = await ready('https://a.example/', SIGN_IN);
		acting.set('chat', 1);
		signIn(page);
		page.submit('#in');
		await captured(page);
		expect(page.tab.offer).toBeUndefined();
	});

	it('keeps the offer until locked passwords are opened', async () => {
		addLogins([{ url: 'https://b.example/', username: 'jo', password: 'x' }]);
		setPrimary('', 'open sesame', false);
		lockPasswords();
		const page = await ready('https://a.example/', SIGN_IN);
		signIn(page);
		page.submit('#in');
		await captured(page);
		answerOffer(page.tab, 'save');
		expect(page.tab.offer).toBeDefined();
		expect(page.sent).toHaveBeenCalledWith(BrowserChannels.passwordsLocked, 't1');
		answerOffer(page.tab, 'dismiss');
		expect(page.tab.offer).toBeUndefined();
	});
});

describe('ordinary form fields', () => {
	const FORM = `<form id="ship"><input name="city"><input name="coupon" autocomplete="off"><input name="number" autocomplete="cc-number">
		<input name="code" autocomplete="one-time-code"><input name="hint" type="hidden" value="x"><button type="submit">Send</button></form>
		<form id="private" autocomplete="off"><input name="reason"></form>`;

	it('remember what was sent, but not what the site asked to forget', async () => {
		const page = await ready('https://forms.example/', FORM);
		for (const [name, value] of [['city', 'Rome'], ['coupon', 'SPRING'], ['number', '4111'], ['code', '123456'], ['reason', 'secret reason']]) {
			page.field(`[name=${name}]`).focus();
			page.type(value);
		}
		page.fire(page.document.querySelector('#ship button')!, 'click');
		page.submit('#private');
		await captured(page);
		const values = (name: string): string[] => formValues('https://forms.example', name);
		expect(values('city')).toEqual(['Rome']);
		for (const name of ['coupon', 'number', 'code', 'hint', 'reason']) expect(values(name)).toEqual([]);
	});

	it('remember nothing in a private tab or a chat that leaves no trace', async () => {
		const page = await ready('https://quiet.example/', FORM);
		Object.assign(page.tab, { route: 'private' });
		page.field('[name=city]').focus();
		page.type('Rome');
		page.submit('#ship');
		await captured(page);
		expect(formValues('https://quiet.example', 'city')).toEqual([]);
	});

	it('offer earlier values, fill the picked one and forget a removed one', async () => {
		rememberForm('https://again.example', [['city', 'Paris']]);
		rememberForm('https://again.example', [['city', 'Rome']]);
		const page = await ready('https://again.example/', FORM);
		page.field('[name=city]').focus();
		await pollAutofill(page.tab);
		expect(labels(page)).toEqual(['Rome', 'Paris']);
		page.press('ArrowDown');
		page.press('Delete', { shiftKey: true });
		await pollAutofill(page.tab);
		expect(formValues('https://again.example', 'city')).toEqual(['Paris']);
		page.stand();
		page.press('ArrowDown');
		page.press('Enter');
		expect(page.field('[name=city]').value).toBe('Paris');
	});

	it('offer saved addresses first, on secure pages only', async () => {
		saveAddress(null, { name: 'Ada Rossi', city: 'Milano', street: 'Via Roma 1' });
		rememberForm('https://shop.example', [['city', 'Rome']]);
		rememberForm('http://shop.example', [['city', 'Rome']]);
		const page = await ready('https://shop.example/', FORM);
		page.field('[name=city]').focus();
		await pollAutofill(page.tab);
		expect(list(page).items).toEqual([{ label: 'Ada Rossi', detail: 'Via Roma 1, Milano' }]);
		page.stand();
		page.press('ArrowDown');
		page.press('Enter');
		await pollAutofill(page.tab);
		expect(page.field('[name=city]').value).toBe('Milano');
		const plain = await ready('http://shop.example/', FORM);
		plain.field('[name=city]').focus();
		await pollAutofill(plain.tab);
		expect(labels(plain)).toEqual(['Rome']);
	});
});
