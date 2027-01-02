import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import { CodingAccount } from '../../../src/renderer/src/pages/settings/pages/coding/Account';
import type { CodingAuthEvent, CodingHarnessInfo } from '../../../src/shared/coding_types';

const coder = { listModels: jest.fn(), connect: jest.fn(), disconnect: jest.fn(), cancelLogin: jest.fn(), answerLogin: jest.fn(), setApiKey: jest.fn(), savedKeys: jest.fn() };
const openExternalUrl = jest.fn();
const harness: CodingHarnessInfo = { id: 'pi', name: 'Pi', provider: { id: 'pi', name: 'Pi' } };
const status = (values: object): object => ({ providers: [{ id: 'pi', name: 'Pi', authentication: 'oauth', configured: false, models: [], ...values }] });
const button = (name: string): HTMLElement => screen.getByRole('button', { name });

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: class { observe = jest.fn(); unobserve = jest.fn(); disconnect = jest.fn(); } });
	HTMLElement.prototype.scrollIntoView = () => undefined;
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	for (const call of Object.values(coder)) call.mockReset().mockResolvedValue(undefined);
	openExternalUrl.mockReset().mockResolvedValue(undefined);
	coder.listModels.mockResolvedValue(status({}));
	coder.savedKeys.mockResolvedValue([]);
	Object.assign(window, { coder, app: { openExternalUrl } });
});

it('starts the program only once asked to check it', async () => {
	render(<CodingAccount harness={harness} onDemand />);
	expect(coder.listModels).not.toHaveBeenCalled();
	await userEvent.setup().click(button('Check'));
	expect(await screen.findByText('Not signed in')).toBeInTheDocument();
	expect(coder.listModels.mock.calls).toEqual([['pi']]);
});

it('shows the code to enter while a browser sign-in waits, and can be stopped', async () => {
	const user = userEvent.setup();
	let send: (event: CodingAuthEvent) => void = () => undefined;
	let stop: (cause: Error) => void = () => undefined;
	coder.connect.mockImplementation((callback: typeof send) => {
		send = callback;
		return new Promise((_resolve, reject) => (stop = reject));
	});
	render(<CodingAccount harness={harness} />);
	await screen.findByText('Not signed in');
	await user.click(button('Sign in'));
	act(() => send({ type: 'device-code', userCode: 'WXYZ-1234', verificationUri: 'https://github.com/login/device' } as CodingAuthEvent));
	const dialog = await screen.findByRole('dialog', { name: 'Sign in to Pi' });
	expect(dialog).toHaveTextContent('WXYZ-1234');
	expect(openExternalUrl.mock.calls).toEqual([['https://github.com/login/device']]);
	await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
	expect(coder.cancelLogin).toHaveBeenCalledTimes(1);
	await act(async () => stop(new Error('Sign-in cancelled.')));
	expect(await screen.findByText('Sign-in cancelled.')).toBeInTheDocument();
	expect(button('Sign in')).toBeInTheDocument();
});

it('shows what to do on the page it opened when the program says so', async () => {
	const user = userEvent.setup();
	let send: (event: CodingAuthEvent) => void = () => undefined;
	coder.connect.mockImplementation((callback: typeof send) => ((send = callback), new Promise(() => undefined)));
	render(<CodingAccount harness={harness} />);
	await screen.findByText('Not signed in');
	await user.click(button('Sign in'));
	act(() => send({ type: 'auth-url', url: 'https://pi.example/login' }));
	expect(openExternalUrl.mock.calls).toEqual([['https://pi.example/login']]);
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	act(() => send({ type: 'auth-url', url: 'https://pi.example/login', instructions: 'Paste the code from the page.' }));
	expect(await screen.findByRole('dialog', { name: 'Sign in to Pi' })).toHaveTextContent('Paste the code from the page.');
});

it('hides a secret it is asked for and sends the answer once', async () => {
	const user = userEvent.setup();
	let send: (event: CodingAuthEvent) => void = () => undefined;
	coder.connect.mockImplementation((callback: typeof send) => {
		send = callback;
		return new Promise(() => undefined);
	});
	render(<CodingAccount harness={harness} />);
	await screen.findByText('Not signed in');
	await user.click(button('Sign in'));
	act(() => send({ type: 'prompt', message: 'API key', secret: true } as CodingAuthEvent));
	const field = within(await screen.findByRole('dialog')).getByLabelText('API key');
	expect(field).toHaveAttribute('type', 'password');
	expect(button('Continue')).toBeDisabled();
	await user.type(field, ' sk-1 {Enter}');
	expect(coder.answerLogin.mock.calls).toEqual([['sk-1', undefined]]);
	await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
	expect(coder.cancelLogin).not.toHaveBeenCalled();
});

it('signs out of one account and keeps the others', async () => {
	const user = userEvent.setup();
	const accounts = [{ id: 'anthropic', name: 'Anthropic' }, { id: 'openai', name: 'OpenAI' }];
	coder.listModels.mockResolvedValue(status({ configured: true, accounts }));
	render(<CodingAccount harness={harness} showAccounts />);
	expect(await screen.findByText('Signed in to Anthropic, OpenAI')).toBeInTheDocument();
	expect(button('Add account')).toBeInTheDocument();
	coder.listModels.mockResolvedValue(status({ configured: true, accounts: [accounts[0]] }));
	await user.click(within(screen.getByText('OpenAI').closest<HTMLElement>('[class*="grid"]')!).getByRole('button', { name: 'Sign out' }));
	expect(await screen.findByText('Signed in to Anthropic')).toBeInTheDocument();
	expect(coder.disconnect.mock.calls).toEqual([['pi', 'openai']]);
});

it('offers no sign-in for a program that signs in with its own command', async () => {
	coder.listModels.mockResolvedValue(status({ managed: true }));
	render(<CodingAccount harness={harness} />);
	expect(await screen.findByText('Installed. Sign in with its own command in a terminal.')).toBeInTheDocument();
	expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('takes a typed key or one saved for a provider the agent can use', async () => {
	const user = userEvent.setup();
	coder.savedKeys.mockResolvedValue([{ id: 'anthropic', name: 'Anthropic' }, { id: 'xai', name: 'xAI' }]);
	render(<CodingAccount harness={{ ...harness, setup: 'key', providers: ['anthropic'] }} />);
	await screen.findByText('Not signed in');
	await user.click(button('Sign in'));
	const dialog = within(await screen.findByRole('dialog'));
	expect(await dialog.findByRole('button', { name: 'Anthropic' })).toBeInTheDocument();
	expect(dialog.queryByRole('button', { name: 'xAI' })).not.toBeInTheDocument();
	await user.click(dialog.getByRole('button', { name: 'Anthropic' }));
	await waitFor(() => expect(coder.setApiKey.mock.calls).toEqual([['', 'pi', 'anthropic']]));
	await user.click(await screen.findByRole('button', { name: 'Sign in' }));
	const field = within(await screen.findByRole('dialog')).getByLabelText('API key');
	expect(field).toHaveAttribute('type', 'password');
	expect(field).toHaveValue('');
	await user.type(field, 'sk-2{Enter}');
	await waitFor(() => expect(coder.setApiKey).toHaveBeenLastCalledWith('sk-2', 'pi', undefined));
});
