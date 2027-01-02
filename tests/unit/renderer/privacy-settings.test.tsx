import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import { Encryption } from '../../../src/renderer/src/pages/settings/pages/privacy/Encryption';
import { Keep } from '../../../src/renderer/src/pages/settings/pages/privacy/Keep';
import { Lock } from '../../../src/renderer/src/pages/settings/pages/privacy/Lock';
import { Personal } from '../../../src/renderer/src/pages/settings/pages/privacy/Personal';
import { Sites } from '../../../src/renderer/src/pages/settings/pages/privacy/Sites';
import { Storage } from '../../../src/renderer/src/pages/settings/pages/privacy/Storage';

const lock = { enabled: true, locked: false, touchId: false, touchIdAvailable: true, hello: false, helloAvailable: false, idleMinutes: 5, resetAvailable: false };
const app = {
	getLock: jest.fn(),
	setLock: jest.fn(),
	refreshHello: jest.fn(),
	lockNow: jest.fn(),
	getVault: jest.fn(),
	setVault: jest.fn(),
	getSites: jest.fn(),
	setSites: jest.fn(),
	getMask: jest.fn(),
	setMask: jest.fn(),
	models: jest.fn(),
	getKeepLess: jest.fn(),
	setKeepLess: jest.fn(),
};
const dataControls = {
	getChatRetention: jest.fn(),
	setChatRetention: jest.fn(),
	getStorageUsage: jest.fn(),
	exportAll: jest.fn(),
	listScopes: jest.fn(),
	previewPurge: jest.fn(),
	purge: jest.fn(),
	export: jest.fn(),
};

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	for (const call of [...Object.values(app), ...Object.values(dataControls)]) call.mockReset();
	app.getLock.mockResolvedValue(lock);
	app.refreshHello.mockResolvedValue(lock);
	app.setLock.mockImplementation(async (update: object) => ({ ...lock, ...update }));
	app.setVault.mockImplementation(async (enabled: boolean) => ({ enabled, available: true }));
	app.setSites.mockImplementation(async (next: unknown) => next);
	app.setMask.mockImplementation(async (next: unknown) => next);
	app.setKeepLess.mockImplementation(async (next: unknown) => next);
	dataControls.getChatRetention.mockResolvedValue(0);
	dataControls.setChatRetention.mockImplementation(async (value: number) => value);
	dataControls.getStorageUsage.mockResolvedValue({ totalBytes: 2_097_152, areas: [{ name: 'sessions', bytes: 1_536 }] });
	dataControls.listScopes.mockResolvedValue([{ kind: 'sessions', sessionIds: ['a', 'b'] }]);
	Object.assign(window, {
		app: { ...app, onLockChanged: () => () => undefined },
		dataControls,
		provider: { getModelProviders: jest.fn().mockResolvedValue([]) },
	});
});

describe('app lock', () => {
	it('is not switched off without the passphrase', async () => {
		const user = userEvent.setup();
		render(<Lock />);
		await user.click(await screen.findByRole('switch', { name: 'App lock' }));
		const dialog = await screen.findByRole('dialog', { name: 'Confirm it is you' });
		expect(app.setLock).not.toHaveBeenCalled();
		app.setLock.mockRejectedValueOnce(new Error('Wrong passphrase.'));
		await user.type(within(dialog).getByLabelText('Current passphrase'), 'nope{Enter}');
		expect(await within(dialog).findByText('Wrong passphrase.')).toBeInTheDocument();
		expect(screen.getByRole('switch', { name: 'App lock', hidden: true })).toBeChecked();
		await user.clear(within(dialog).getByLabelText('Current passphrase'));
		await user.type(within(dialog).getByLabelText('Current passphrase'), 'right{Enter}');
		await waitFor(() => expect(app.setLock).toHaveBeenLastCalledWith({ enabled: false, current: 'right' }));
		await waitFor(() => expect(screen.getByRole('switch', { name: 'App lock' })).not.toBeChecked());
	});

	it('takes a longer wait only with the passphrase, and a shorter one at once', async () => {
		const user = userEvent.setup();
		render(<Lock />);
		await user.click(await screen.findByRole('combobox', { name: 'Lock after' }));
		await user.click(await screen.findByRole('option', { name: '1 minute' }));
		await waitFor(() => expect(app.setLock).toHaveBeenCalledWith({ enabled: true, idleMinutes: 1 }));

		app.setLock.mockClear();
		await user.click(screen.getByRole('combobox', { name: 'Lock after' }));
		await user.click(await screen.findByRole('option', { name: 'Never' }));
		const dialog = await screen.findByRole('dialog', { name: 'Confirm it is you' });
		expect(app.setLock).not.toHaveBeenCalled();
		await user.type(within(dialog).getByLabelText('Current passphrase'), 'right{Enter}');
		await waitFor(() => expect(app.setLock).toHaveBeenCalledWith({ enabled: true, idleMinutes: 0, current: 'right' }));
	});

	it('offers Touch ID only where there is one', async () => {
		const { unmount } = render(<Lock />);
		expect(await screen.findByRole('switch', { name: 'Unlock with Touch ID' })).toBeInTheDocument();
		unmount();
		app.getLock.mockResolvedValue({ ...lock, touchIdAvailable: false });
		app.refreshHello.mockResolvedValue({ ...lock, touchIdAvailable: false });
		render(<Lock />);
		await screen.findByRole('switch', { name: 'App lock' });
		expect(screen.queryByRole('switch', { name: 'Unlock with Touch ID' })).not.toBeInTheDocument();
	});

	it('takes a new passphrase only when it is long enough and typed twice the same', async () => {
		const user = userEvent.setup();
		app.getLock.mockResolvedValue({ ...lock, enabled: false });
		app.refreshHello.mockResolvedValue({ ...lock, enabled: false });
		render(<Lock />);
		await user.click(await screen.findByRole('switch', { name: 'App lock' }));
		const dialog = await screen.findByRole('dialog', { name: 'Choose a passphrase' });
		expect(within(dialog).queryByLabelText('Current passphrase')).not.toBeInTheDocument();
		await user.type(within(dialog).getByLabelText('Passphrase'), 'abc');
		await user.type(within(dialog).getByLabelText('Confirm passphrase'), 'abc{Enter}');
		expect(within(dialog).getByText('Use at least 4 characters.')).toBeInTheDocument();
		await user.type(within(dialog).getByLabelText('Passphrase'), 'd');
		await user.type(within(dialog).getByLabelText('Confirm passphrase'), 'x{Enter}');
		expect(within(dialog).getByText('The passphrases do not match.')).toBeInTheDocument();
		expect(app.setLock).not.toHaveBeenCalled();
		await user.type(within(dialog).getByLabelText('Confirm passphrase'), '{Backspace}d{Enter}');
		await waitFor(() => expect(app.setLock).toHaveBeenCalledWith({ enabled: true, passphrase: 'abcd', current: undefined }));
	});
});

describe('old chats', () => {
	const pick = async (user: ReturnType<typeof userEvent.setup>, name: string): Promise<void> => {
		const field = await screen.findByRole('combobox', { name: 'Delete old chats' });
		await waitFor(() => expect(field).toBeEnabled());
		await user.click(field);
		await user.click(await screen.findByRole('option', { name }));
	};
	const show = (): void => {
		render(
			<MemoryRouter>
				<Storage />
			</MemoryRouter>
		);
	};

	it('are deleted sooner only after the question is confirmed', async () => {
		const user = userEvent.setup();
		dataControls.getChatRetention.mockResolvedValue(90);
		show();
		await pick(user, 'After 30 days');
		const dialog = await screen.findByRole('dialog', { name: 'Delete old chats?' });
		expect(dialog).toHaveTextContent('Chats with no activity for 30 days are deleted with their attachments, in every workspace.');
		await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
		expect(dataControls.setChatRetention).not.toHaveBeenCalled();
		expect(await screen.findByRole('combobox', { name: 'Delete old chats' })).toHaveTextContent('After 90 days');

		await pick(user, 'After 30 days');
		await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
		await waitFor(() => expect(dataControls.setChatRetention).toHaveBeenCalledWith(30));
	});

	it('are asked about when they were kept for ever', async () => {
		const user = userEvent.setup();
		show();
		await pick(user, 'After 90 days');
		expect(await screen.findByRole('dialog', { name: 'Delete old chats?' })).toBeInTheDocument();
		expect(dataControls.setChatRetention).not.toHaveBeenCalled();
	});

	it('are kept longer without a question', async () => {
		const user = userEvent.setup();
		dataControls.getChatRetention.mockResolvedValue(30);
		show();
		await pick(user, 'Never');
		await waitFor(() => expect(dataControls.setChatRetention).toHaveBeenCalledWith(0));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('are purged as they are by then, with the id that the app gave for them', async () => {
		const user = userEvent.setup();
		dataControls.previewPurge.mockResolvedValue({ confirmationId: 'seen-1' });
		dataControls.purge.mockImplementation(async () => {
			dataControls.listScopes.mockResolvedValue([]);
			return true;
		});
		show();
		expect(await screen.findByText('2 sessions: chats, voice conversations, task runs and subagents.')).toBeInTheDocument();
		dataControls.listScopes.mockResolvedValue([{ kind: 'sessions', sessionIds: ['b'] }]);
		await user.click(screen.getByRole('button', { name: 'Purge' }));
		await waitFor(() => expect(dataControls.purge).toHaveBeenCalledWith({ kind: 'sessions', sessionIds: ['b'] }, 'seen-1'));
		expect(dataControls.previewPurge).toHaveBeenCalledWith({ kind: 'sessions', sessionIds: ['b'] });
		expect(await screen.findByText('0 sessions: chats, voice conversations, task runs and subagents.')).toBeInTheDocument();
	});

	it('are exported without those deleted since the page was opened', async () => {
		const user = userEvent.setup();
		show();
		expect(await screen.findByText('2 sessions: chats, voice conversations, task runs and subagents.')).toBeInTheDocument();
		dataControls.listScopes.mockResolvedValue([{ kind: 'sessions', sessionIds: ['b'] }]);
		await user.click(screen.getByRole('button', { name: 'Export' }));
		await waitFor(() => expect(dataControls.export).toHaveBeenCalledWith({ kind: 'sessions', sessionIds: ['b'] }));
		expect(await screen.findByText('1 session: chats, voice conversations, task runs and subagents.')).toBeInTheDocument();
	});

	it('are counted in the storage that is used', async () => {
		show();
		expect(await screen.findByText('2.0 MB')).toBeInTheDocument();
		expect(screen.getByText('1.5 KB')).toBeInTheDocument();
	});
});

describe('encryption', () => {
	it('shows what the app really does when a change failed', async () => {
		const user = userEvent.setup();
		app.getVault.mockResolvedValue({ enabled: true, available: true });
		app.setVault.mockRejectedValue(new Error('A chat is running.'));
		render(<Encryption />);
		await user.click(await screen.findByRole('switch', { name: 'Encrypt data on this device' }));
		expect(app.setVault).toHaveBeenCalledWith(false);
		expect(await screen.findByText('A chat is running.')).toBeInTheDocument();
		expect(screen.getByRole('switch', { name: 'Encrypt data on this device' })).toBeChecked();
		app.getVault.mockResolvedValue({ enabled: false, available: true });
		await user.click(screen.getByRole('switch', { name: 'Encrypt data on this device' }));
		await waitFor(() => expect(screen.getByRole('switch', { name: 'Encrypt data on this device' })).not.toBeChecked());
	});

	it('cannot be changed without a keychain', async () => {
		app.getVault.mockResolvedValue({ enabled: false, available: false });
		render(<Encryption />);
		expect(await screen.findByRole('switch', { name: 'Encrypt data on this device' })).toHaveAttribute('aria-disabled', 'true');
		expect(screen.getByText('The system keychain is unavailable on this device, so encryption cannot be changed.')).toBeInTheDocument();
	});
});

describe('sites that commands may reach', () => {
	it('are added to and taken off the list that is there', async () => {
		const user = userEvent.setup();
		app.getSites.mockResolvedValue({ strict: true, hosts: ['npmjs.org'] });
		render(<Sites />);
		await user.type(await screen.findByRole('textbox', { name: 'Add a site' }), 'github.com{Enter}');
		expect(app.setSites).toHaveBeenLastCalledWith({ strict: true, hosts: ['npmjs.org', 'github.com'] });
		await waitFor(() => expect(screen.getByRole('textbox', { name: 'Add a site' })).toHaveValue(''));
		await user.click(screen.getByRole('button', { name: 'Remove npmjs.org' }));
		expect(app.setSites).toHaveBeenLastCalledWith({ strict: true, hosts: ['github.com'] });
		await user.click(screen.getByRole('switch', { name: 'Only allowed sites' }));
		expect(app.setSites).toHaveBeenLastCalledWith({ strict: false, hosts: ['github.com'] });
	});

	it('keep a refused address in the field and out of the list', async () => {
		const user = userEvent.setup();
		app.getSites.mockResolvedValue({ strict: true, hosts: [] });
		app.setSites.mockRejectedValue(new Error('Not a site: localhost'));
		render(<Sites />);
		await user.type(await screen.findByRole('textbox', { name: 'Add a site' }), 'localhost{Enter}');
		expect(await screen.findByText('Not a site: localhost')).toBeInTheDocument();
		expect(screen.getByRole('textbox', { name: 'Add a site' })).toHaveValue('localhost');
		expect(screen.queryByRole('button', { name: 'Remove localhost' })).not.toBeInTheDocument();
	});
});

it('hides a term of the user next to the ones already hidden', async () => {
	const user = userEvent.setup();
	app.getMask.mockResolvedValue({ personal: true, terms: ['Mario Rossi'] });
	render(<Personal />);
	await user.type(await screen.findByRole('textbox', { name: 'Hide a term' }), 'Via Roma 1');
	await user.click(screen.getByRole('button', { name: 'Add' }));
	expect(app.setMask).toHaveBeenLastCalledWith({ personal: true, terms: ['Mario Rossi', 'Via Roma 1'] });
	await user.click(await screen.findByRole('button', { name: 'Remove Mario Rossi' }));
	expect(app.setMask).toHaveBeenLastCalledWith({ personal: true, terms: ['Via Roma 1'] });
});

it('keeps a term that could not be hidden in the field', async () => {
	const user = userEvent.setup();
	app.getMask.mockResolvedValue({ personal: true, terms: [] });
	app.setMask.mockRejectedValue(new Error('The disk is full.'));
	render(<Personal />);
	await user.type(await screen.findByRole('textbox', { name: 'Hide a term' }), 'Via Roma 1{Enter}');
	expect(await screen.findByText('The disk is full.')).toBeInTheDocument();
	expect(screen.getByRole('textbox', { name: 'Hide a term' })).toHaveValue('Via Roma 1');
});

it('offers to have providers keep less only when one of them can', async () => {
	const user = userEvent.setup();
	app.models.mockResolvedValue([{ id: 'gpt', type: 'llm', metadata: {} }]);
	app.getKeepLess.mockResolvedValue(false);
	const { unmount } = render(<Keep />);
	await waitFor(() => expect(app.models).toHaveBeenCalled());
	await Promise.resolve();
	expect(app.getKeepLess).not.toHaveBeenCalled();
	expect(screen.queryByRole('switch')).not.toBeInTheDocument();
	unmount();

	app.models.mockResolvedValue([{ id: 'gpt', type: 'llm', metadata: { keepLess: { store: false } } }]);
	render(<Keep />);
	await user.click(await screen.findByRole('switch', { name: 'Ask providers to keep less' }));
	expect(app.setKeepLess).toHaveBeenCalledWith(true);
});
