import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import BrowserPasswordsPage from '../../../src/renderer/src/pages/settings/pages/browser/passwords/Page';

const status = { available: true, count: 2, keystore: 'macOS Keychain', check: 'none', verified: false, primary: { set: false, locked: false, touch: false }, touchIdAvailable: false };
const pane = {
	passwordsList: jest.fn(),
	passwordsNever: jest.fn(),
	passwordsStatus: jest.fn(),
	passwordsReveal: jest.fn(),
	passwordsCopy: jest.fn(),
	passwordsExport: jest.fn(),
	passwordsClear: jest.fn(),
	passwordsDelete: jest.fn(),
	passwordsRestore: jest.fn(),
	passwordsUnlock: jest.fn(),
	passwordsUpdate: jest.fn(),
	passwordsAdd: jest.fn(),
	passwordsPrimarySet: jest.fn(),
	passwordsLock: jest.fn(),
};
const row = (site: string): HTMLElement => screen.getByText(site).closest<HTMLElement>('[class*="grid"]')!;
const show = async (): Promise<ReturnType<typeof userEvent.setup>> => {
	render(<BrowserPasswordsPage />);
	await screen.findByText('bank.example');
	return userEvent.setup();
};

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	for (const call of Object.values(pane)) call.mockReset().mockResolvedValue(undefined);
	pane.passwordsList.mockResolvedValue([
		{ id: 'a', url: 'https://bank.example/login', username: 'mario' },
		{ id: 'b', url: 'https://mail.example', username: '' },
	]);
	pane.passwordsNever.mockResolvedValue([]);
	pane.passwordsStatus.mockResolvedValue(status);
	pane.passwordsReveal.mockResolvedValue('s3cret');
	Object.assign(window, { browserPane: pane });
});

it('shows no password until the passphrase was right, and only the one asked for', async () => {
	pane.passwordsStatus.mockResolvedValue({ ...status, check: 'passphrase' });
	pane.passwordsReveal.mockRejectedValueOnce(new Error('Wrong passphrase.'));
	const user = await show();
	await user.click(within(row('bank.example')).getByRole('button', { name: 'Show password' }));
	const dialog = await screen.findByRole('dialog', { name: 'Confirm it is you' });
	expect(pane.passwordsReveal).not.toHaveBeenCalled();
	await user.type(within(dialog).getByLabelText('Passphrase'), 'nope{Enter}');
	expect(await within(dialog).findByText('Wrong passphrase.')).toBeInTheDocument();
	expect(screen.queryByText(/s3cret/)).not.toBeInTheDocument();
	await user.clear(within(dialog).getByLabelText('Passphrase'));
	await user.type(within(dialog).getByLabelText('Passphrase'), 'right{Enter}');
	expect(await screen.findByText('mario · s3cret')).toBeInTheDocument();
	expect(pane.passwordsReveal.mock.calls).toEqual([['a', 'nope'], ['a', 'right']]);
	expect(screen.getByText('No username')).toBeInTheDocument();
});

it('hides a shown password after a minute', async () => {
	await show();
	jest.useFakeTimers();
	try {
		await act(async () => within(row('bank.example')).getByRole('button', { name: 'Show password' }).click());
		await act(async () => undefined);
		expect(screen.getByText('mario · s3cret')).toBeInTheDocument();
		act(() => void jest.advanceTimersByTime(59_999));
		expect(screen.getByText('mario · s3cret')).toBeInTheDocument();
		act(() => void jest.advanceTimersByTime(1));
		expect(screen.queryByText(/s3cret/)).not.toBeInTheDocument();
	} finally {
		jest.useRealTimers();
	}
});

it.each([
	['copies', 'Copy password', 'passwordsCopy', ['a', 'right']],
	['exports', 'Export', 'passwordsExport', ['right']],
] as const)('%s only after the same check', async (_name, button, call, sent) => {
	pane.passwordsStatus.mockResolvedValue({ ...status, check: 'passphrase' });
	const user = await show();
	await user.click(screen.getAllByRole('button', { name: button })[0]);
	const dialog = await screen.findByRole('dialog', { name: 'Confirm it is you' });
	expect(pane[call]).not.toHaveBeenCalled();
	await user.type(within(dialog).getByLabelText('Passphrase'), 'right{Enter}');
	await waitFor(() => expect(pane[call]).toHaveBeenCalledWith(...sent));
});

it('opens a locked store before a password can be changed, and never shows the old one', async () => {
	pane.passwordsStatus.mockResolvedValue({ ...status, check: 'primary', primary: { set: true, locked: true, touch: false } });
	const user = await show();
	await user.click(within(row('bank.example')).getByRole('button', { name: 'Edit' }));
	const check = await screen.findByRole('dialog', { name: 'Confirm it is you' });
	await user.type(within(check).getByLabelText('Primary password'), 'primary-1{Enter}');
	expect(pane.passwordsUnlock).toHaveBeenCalledWith('primary-1');
	const dialog = await screen.findByRole('dialog', { name: 'Edit saved password' });
	expect(within(dialog).getByLabelText('New password')).toHaveValue('');
	expect(within(dialog).getByLabelText('Username')).toHaveValue('mario');
	await user.clear(within(dialog).getByLabelText('Username'));
	await user.type(within(dialog).getByLabelText('Username'), 'luigi{Enter}');
	await waitFor(() => expect(pane.passwordsUpdate).toHaveBeenCalledWith('a', { url: 'https://bank.example/login', username: 'luigi', password: '' }));
});

it('deletes one password and can bring it back', async () => {
	const user = await show();
	await user.click(within(row('bank.example')).getByRole('button', { name: 'Delete' }));
	expect(pane.passwordsDelete.mock.calls).toEqual([['a']]);
	await user.click(await screen.findByRole('button', { name: 'Undo' }));
	expect(pane.passwordsRestore).toHaveBeenCalledTimes(1);
	await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument());
});

it('takes a primary password only when it is typed twice the same', async () => {
	const user = await show();
	await user.click(await screen.findByRole('button', { name: 'Set up primary password' }));
	const dialog = await screen.findByRole('dialog', { name: 'Set up primary password' });
	expect(dialog).toHaveTextContent('A forgotten primary password cannot be recovered');
	await user.type(within(dialog).getByLabelText('New primary password'), 'long-enough');
	await user.type(within(dialog).getByLabelText('Repeat it'), 'long-enougj{Enter}');
	expect(await within(dialog).findByText('The two passwords are not the same.')).toBeInTheDocument();
	expect(pane.passwordsPrimarySet).not.toHaveBeenCalled();
	await user.type(within(dialog).getByLabelText('Repeat it'), '{Backspace}h{Enter}');
	await waitFor(() => expect(pane.passwordsPrimarySet).toHaveBeenCalledWith('', 'long-enough', false));
});

it('removes the primary password only with the current one', async () => {
	pane.passwordsStatus.mockResolvedValue({ ...status, primary: { set: true, locked: false, touch: false } });
	const user = await show();
	await user.click(await screen.findByRole('button', { name: 'Remove primary password' }));
	const dialog = await screen.findByRole('dialog', { name: 'Remove primary password' });
	expect(pane.passwordsPrimarySet).not.toHaveBeenCalled();
	await user.type(within(dialog).getByLabelText('Current primary password'), 'primary-1{Enter}');
	await waitFor(() => expect(pane.passwordsPrimarySet).toHaveBeenCalledWith('primary-1', null, false));
});

it('hides what was shown when it is changed or the store is locked by hand', async () => {
	pane.passwordsStatus.mockResolvedValue({ ...status, check: 'primary', primary: { set: true, locked: false, touch: false }, verified: true });
	const user = await show();
	await user.click(within(row('bank.example')).getByRole('button', { name: 'Show password' }));
	expect(await screen.findByText('mario · s3cret')).toBeInTheDocument();
	await user.click(within(row('bank.example')).getByRole('button', { name: 'Edit' }));
	const dialog = await screen.findByRole('dialog', { name: 'Edit saved password' });
	await user.type(within(dialog).getByLabelText('New password'), 'changed{Enter}');
	await waitFor(() => expect(screen.queryByText(/s3cret/)).not.toBeInTheDocument());
	await user.click(within(row('bank.example')).getByRole('button', { name: 'Show password' }));
	expect(await screen.findByText('mario · s3cret')).toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Lock now' }));
	await waitFor(() => expect(screen.queryByText(/s3cret/)).not.toBeInTheDocument());
});
