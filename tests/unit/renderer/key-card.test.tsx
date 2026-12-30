import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KeyCard } from '../../../src/renderer/src/pages/home/components/KeyCard';
import { CUSTOM_PROVIDER_ID } from '../../../src/shared/providers/custom';
import { flush } from './flush';

const mockAuth = { state: { status: 'signedOut' }, localOnly: false };
jest.mock('../../../src/renderer/src/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../../../src/renderer/src/components/app/SignIn', () => ({ SignIn: ({ open }: { open: boolean }) => (open ? <div role="dialog" /> : null) }));

const provider = { getModelProviders: jest.fn(), list: jest.fn(), set: jest.fn(), login: jest.fn() };
const onSaved = jest.fn();
async function show(providerId: string) {
	const view = render(<KeyCard providerId={providerId} onSaved={onSaved} />);
	await flush();
	return view;
}
const field = (): HTMLElement => screen.getByLabelText('chat.key.placeholder');
const send = (): HTMLElement => screen.getByRole('button', { name: /chat\.key\./ });

beforeEach(() => {
	mockAuth.state = { status: 'signedOut' };
	mockAuth.localOnly = false;
	for (const mock of [...Object.values(provider), onSaved]) mock.mockReset();
	provider.getModelProviders.mockResolvedValue([
		{ id: 'openai', name: 'OpenAI', authentication: 'key' },
		{ id: 'kucedr', name: 'Kucedr', authentication: 'account' },
		{ id: 'genesis', name: 'Genesis', authentication: 'eulogin' },
	]);
	provider.list.mockResolvedValue([{ id: CUSTOM_PROVIDER_ID, name: 'Own server', baseUrl: 'http://localhost:1234/v1' }]);
	provider.set.mockResolvedValue({ id: 'openai' });
	Object.defineProperty(window, 'provider', { configurable: true, value: provider });
});

it('saves a key hidden from view and sends the message again', async () => {
	await show('openai');
	expect(field()).toHaveAttribute('type', 'password');
	expect(send()).toBeDisabled();
	await userEvent.type(field(), '  sk-secret  ');
	await userEvent.click(send());
	expect(provider.set.mock.calls).toEqual([[{ kind: 'models', id: 'openai', apiKey: 'sk-secret' }]]);
	expect(onSaved).toHaveBeenCalledTimes(1);
	expect(field()).toHaveValue('');
});

it('keeps the address of the own server', async () => {
	await show(CUSTOM_PROVIDER_ID);
	await userEvent.type(field(), 'key');
	await userEvent.click(send());
	expect(provider.set.mock.calls).toEqual([[{ kind: 'models', id: CUSTOM_PROVIDER_ID, apiKey: 'key', baseUrl: 'http://localhost:1234/v1' }]]);
});

it('keeps what was typed when the key was not saved, and sends nothing', async () => {
	await show('openai');
	provider.set.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('The keystore is locked.'));
	await userEvent.type(field(), 'key');
	await userEvent.click(send());
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	await userEvent.click(send());
	expect(await screen.findByRole('alert')).toHaveTextContent('The keystore is locked.');
	expect(field()).toHaveValue('key');
	expect(onSaved).not.toHaveBeenCalled();
});

it('signs in where there is no key to type', async () => {
	await show('genesis');
	expect(screen.queryByLabelText('chat.key.placeholder')).not.toBeInTheDocument();
	await userEvent.click(send());
	expect(provider.login.mock.calls).toEqual([['genesis']]);
	expect(provider.set).not.toHaveBeenCalled();
	await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
});

it('sends again once the user has signed in to the account, not before', async () => {
	mockAuth.state = { status: 'signedIn' };
	mockAuth.localOnly = true;
	const { rerender } = await show('kucedr');
	await userEvent.click(send());
	expect(screen.getByRole('dialog')).toBeInTheDocument();
	expect(onSaved).not.toHaveBeenCalled();
	mockAuth.localOnly = false;
	rerender(<KeyCard providerId="kucedr" onSaved={onSaved} />);
	await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(provider.login).not.toHaveBeenCalled();
});
