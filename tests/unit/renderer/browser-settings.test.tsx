import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import BrowserHistoryPage from '../../../src/renderer/src/pages/settings/pages/browser/history/Page';
import BrowserSettingsPage from '../../../src/renderer/src/pages/settings/pages/browser/Page';

jest.mock('../../../src/renderer/src/lib/platform', () => ({ ...jest.requireActual('../../../src/renderer/src/lib/platform'), IS_MAC: false }));
jest.mock('../../../src/renderer/src/pages/settings/pages/browser/Vpn', () => ({ __esModule: true, default: () => null }));

const calls = ['sources', 'library', 'passwordsStatus', 'connections', 'connectionsSet', 'cursor', 'cursorSet', 'reopenTabs', 'agentProfile', 'agentProfileCarry', 'agentProfileDelete', 'importData', 'importPicked', 'historyClear', 'bookmarksClear', 'siteDataClear', 'history', 'historyDelete', 'torFind', 'searchSet', 'passwordsImport'] as const;
const pane = Object.fromEntries(calls.map((name) => [name, jest.fn()])) as Record<(typeof calls)[number], jest.Mock>;
const chrome = { id: 'chrome', app: 'Chrome', profile: 'Work', folder: '/chrome', kinds: ['bookmarks', 'history'], used: 1, signIns: true };
const firefox = { ...chrome, id: 'firefox', app: 'Firefox', profile: 'Default' };

const show = async (page = <BrowserSettingsPage />): Promise<ReturnType<typeof userEvent.setup>> => {
	render(<MemoryRouter>{page}</MemoryRouter>);
	return userEvent.setup();
};

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	for (const call of Object.values(pane)) call.mockReset().mockResolvedValue(undefined);
	pane.sources.mockResolvedValue([chrome, firefox, { ...chrome, id: 'safari', app: 'Safari', profile: '', closed: true }]);
	pane.library.mockResolvedValue({ bookmarks: 2, history: 3, search: 'https://duckduckgo.com/?q=%s' });
	pane.passwordsStatus.mockResolvedValue({ available: true, count: 0 });
	pane.connections.mockResolvedValue({ tor: '', proxy: '' });
	pane.cursor.mockResolvedValue(true);
	pane.reopenTabs.mockResolvedValue(true);
	pane.agentProfile.mockResolvedValue(false);
	Object.assign(window, { browserPane: pane, app: { openSystemPreference: jest.fn() } });
});

it('brings no sign-ins over from another browser unless they are chosen', async () => {
	const user = await show();
	await user.click(await screen.findByRole('checkbox', { name: 'Firefox — Default' }));
	pane.importData.mockResolvedValue({ bookmarks: 5, history: 9, errors: [] });
	await user.click(screen.getByRole('button', { name: 'Import' }));
	expect(await screen.findByText('Bookmarks imported: 5. History entries imported: 9.')).toBeInTheDocument();
	expect(pane.importData.mock.calls).toEqual([[{ sources: ['chrome'], bookmarks: true, history: true, settings: true, signIns: false }]]);

	await user.click(screen.getByRole('checkbox', { name: 'Sign-ins' }));
	pane.importData.mockResolvedValue({ bookmarks: 0, history: 0, signIns: 1, errors: ['Chrome is locked.'] });
	await user.click(screen.getByRole('button', { name: 'Import' }));
	expect(await screen.findByText(/1 sign-in brought over\. Chrome is locked\./)).toBeInTheDocument();
	expect(pane.importData).toHaveBeenLastCalledWith(expect.objectContaining({ signIns: true }));
});

it('never takes sign-ins from a file or folder, and nothing when nothing is chosen', async () => {
	const user = await show();
	await user.click(await screen.findByRole('checkbox', { name: 'Sign-ins' }));
	pane.importPicked.mockResolvedValue(null);
	await user.click(screen.getByRole('button', { name: en.settings.browser.chooseFolder }));
	await waitFor(() => expect(pane.importPicked.mock.calls).toEqual([[{ folder: true, bookmarks: true, history: true, settings: true, signIns: false }]]));
	for (const name of ['Bookmarks', 'History', 'Default search engine', 'Sign-ins']) await user.click(screen.getByRole('checkbox', { name }));
	expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled();
	expect(screen.getByRole('button', { name: en.settings.browser.chooseFolder })).toBeDisabled();
});

it('leaves the counts as they are when clearing the history was refused', async () => {
	const user = await show();
	await screen.findByText('Bookmarks: 2, history entries: 3.');
	pane.library.mockResolvedValue({ bookmarks: 2, history: 0, search: '' });
	pane.historyClear.mockResolvedValueOnce(false).mockResolvedValue(true);
	await user.click(screen.getByRole('button', { name: 'Clear history' }));
	expect(screen.getByText('Bookmarks: 2, history entries: 3.')).toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Clear history' }));
	expect(await screen.findByText('Bookmarks: 2, history entries: 0.')).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Clear history' })).toBeDisabled();
	expect(pane.bookmarksClear).not.toHaveBeenCalled();
});

it('keeps the earlier agent browser until its removal was agreed to', async () => {
	pane.agentProfile.mockResolvedValue(true);
	pane.agentProfileDelete.mockResolvedValueOnce(false).mockResolvedValue(true);
	const user = await show();
	await user.click(await screen.findByRole('button', { name: 'Move to bin…' }));
	expect(screen.getByText('Earlier agent browser')).toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Move to bin…' }));
	await waitFor(() => expect(screen.queryByText('Earlier agent browser')).not.toBeInTheDocument());
});

it('does not look for Tor at an address that was refused', async () => {
	const user = await show();
	await user.type(await screen.findByRole('textbox', { name: 'Tor' }), 'example.com:9050');
	pane.connectionsSet.mockRejectedValueOnce(new Error('Tor must run on this computer.'));
	await user.click(screen.getByRole('button', { name: 'Check' }));
	expect(await screen.findByText('Tor must run on this computer.')).toBeInTheDocument();
	expect(pane.torFind).not.toHaveBeenCalled();
	pane.torFind.mockResolvedValue(null);
	await user.click(screen.getByRole('button', { name: 'Check' }));
	expect(await screen.findByText(en.settings.browser.connections.torMissing)).toBeInTheDocument();
});

it('puts a switch back when its change was not saved', async () => {
	const user = await show();
	pane.cursorSet.mockRejectedValue(new Error('busy'));
	const pointer = await screen.findByRole('switch', { name: "Show the agent's pointer" });
	await user.click(pointer);
	expect(pane.cursorSet).toHaveBeenCalledWith(false);
	await waitFor(() => expect(pointer).toBeChecked());
});

it('finds visited pages and deletes one of them', async () => {
	const visit = { url: 'https://example.com/invoice', title: 'Invoice', visits: 1, last: Date.UTC(2026, 11, 29, 12) };
	pane.history.mockResolvedValue([visit, { ...visit, url: 'https://news.example/', title: '' }]);
	const user = await show(<BrowserHistoryPage />);
	await screen.findByText('Invoice');
	await user.type(screen.getByRole('searchbox'), 'NEWS');
	expect(screen.queryByText('Invoice')).not.toBeInTheDocument();
	const row = screen.getByText('https://news.example/').closest<HTMLElement>('[class*="grid"]')!;
	await user.click(within(row).getByRole('button', { name: 'Delete' }));
	await waitFor(() => expect(pane.history).toHaveBeenCalledTimes(2));
	expect(pane.historyDelete.mock.calls).toEqual([['https://news.example/']]);
});
