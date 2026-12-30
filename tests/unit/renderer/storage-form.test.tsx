import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import Configuration from '../../../src/renderer/src/pages/settings/pages/scripts/details/Configuration';
import StorageForm from '../../../src/renderer/src/pages/settings/pages/scripts/details/StorageForm';
import type { StorageProvider } from '../../../src/shared/storage_types';

const saved = {
	id: 's1',
	name: 'Backups',
	bucket: 'my-bucket',
	region: 'eu-west-1',
	endpoint: '',
	accessKeyId: 'AK1',
	secretHint: '****abcd',
	hasSecretAccessKey: true,
	hasPassphrase: true,
	forcePathStyle: false,
} as unknown as StorageProvider;
const saveProvider = jest.fn();
const onSaved = jest.fn();
const save = (): HTMLElement => screen.getByRole('button', { name: 'Save' });
const sent = (): Record<string, unknown> => saveProvider.mock.lastCall[0];

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	saveProvider.mockReset().mockResolvedValue(saved);
	onSaved.mockReset();
	Object.assign(window, { storage: { saveProvider } });
});

it('takes a backup passphrase only when it is typed twice the same', async () => {
	const user = userEvent.setup();
	render(<StorageForm provider={saved} onSaved={onSaved} enabledPresetIds={[]} />);
	expect(save()).toBeEnabled();
	await user.type(screen.getByLabelText('Backup passphrase'), 'correct horse');
	expect(save()).toBeDisabled();
	await user.type(screen.getByLabelText('Confirm passphrase'), 'correct hors');
	expect(screen.getByText('The passphrases do not match.')).toBeInTheDocument();
	expect(save()).toBeDisabled();
	await user.type(screen.getByLabelText('Confirm passphrase'), 'e{Enter}');
	await waitFor(() => expect(onSaved).toHaveBeenCalled());
	expect(sent()).toMatchObject({ id: 's1', passphrase: 'correct horse' });
	expect(screen.getByLabelText('Backup passphrase')).toHaveValue('');
});

it('keeps the saved secret and passphrase when neither is touched', async () => {
	const user = userEvent.setup();
	render(<StorageForm provider={saved} onSaved={onSaved} enabledPresetIds={[]} />);
	expect(screen.getByLabelText('Secret access key')).toHaveValue('');
	expect(screen.getByLabelText('Secret access key')).toHaveAttribute('placeholder', '****abcd');
	await user.type(screen.getByLabelText('Name'), ' 2');
	await user.click(save());
	expect(sent()).toMatchObject({ name: 'Backups 2', secretAccessKey: '', passphrase: '' });
});

it('removes the passphrase only by its own switch, and says what that means', async () => {
	const user = userEvent.setup();
	render(<StorageForm provider={saved} onSaved={onSaved} enabledPresetIds={[]} />);
	expect(screen.getByText(/Later backups are uploaded without encryption/)).toBeInTheDocument();
	await user.click(screen.getByRole('switch', { name: /Remove the saved passphrase/ }));
	expect(screen.getByLabelText('Backup passphrase')).toBeDisabled();
	await user.click(save());
	expect(sent().passphrase).toBeNull();
});

it('needs a secret for a new connection, keeps the form when it fails and says why', async () => {
	const user = userEvent.setup();
	saveProvider.mockRejectedValue(new Error('The bucket does not exist.'));
	render(<StorageForm onSaved={onSaved} enabledPresetIds={[]} />);
	await user.type(screen.getByLabelText('Name'), 'Mine');
	await user.type(screen.getByLabelText('Bucket'), 'b');
	await user.type(screen.getByLabelText('Access key ID'), 'AK');
	expect(save()).toBeDisabled();
	await user.type(screen.getByLabelText('Secret access key'), 'secret');
	expect(screen.queryByRole('switch', { name: /Remove the saved passphrase/ })).not.toBeInTheDocument();
	await user.click(save());
	expect(await screen.findByText('The bucket does not exist.')).toBeInTheDocument();
	expect(screen.getByLabelText('Bucket')).toHaveValue('b');
	expect(onSaved).not.toHaveBeenCalled();
});

it.each([
	['a first connection', [], true],
	['one without a passphrase', [{ ...saved, hasPassphrase: false }], true],
	['one with a passphrase', [saved], false],
])('warns on the page of the script that files are stored readable for %s', async (_name, providers, warned) => {
	Object.assign(window, { storage: { saveProvider, listProviders: async () => providers, getSettings: async () => ({ providerId: 's1' }) } });
	render(<Configuration />);
	await screen.findByLabelText('Bucket');
	expect(screen.queryByText(/files are stored readable for anyone who can open the bucket/) !== null).toBe(warned);
});
