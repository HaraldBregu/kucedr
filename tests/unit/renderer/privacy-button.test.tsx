import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import { PrivacyButton } from '../../../src/renderer/src/components/app/navigationbar/PrivacyButton';

const lock = { enabled: true, locked: false, touchId: false, touchIdAvailable: false, hello: false, helloAvailable: false, idleMinutes: 5, resetAvailable: false };
const app = { getLock: jest.fn(), setLock: jest.fn(), onLockChanged: jest.fn(), getVault: jest.fn(), setVault: jest.fn(), getMask: jest.fn(), setMask: jest.fn(), getSites: jest.fn(), setSites: jest.fn(), getKeepLess: jest.fn(), setKeepLess: jest.fn(), models: jest.fn() };
const labels = en.settings.privacy;

const open = async (): Promise<ReturnType<typeof userEvent.setup>> => {
	const user = userEvent.setup();
	render(
		<MemoryRouter>
			<PrivacyButton />
		</MemoryRouter>
	);
	await user.click(screen.getByRole('button', { name: 'Privacy' }));
	await screen.findByText('All privacy settings');
	return user;
};
const toggle = (name: string): HTMLElement => screen.getByRole('switch', { name });

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	for (const call of Object.values(app)) call.mockReset();
	app.getLock.mockResolvedValue(lock);
	app.onLockChanged.mockReturnValue(() => undefined);
	app.getVault.mockResolvedValue({ enabled: false, available: true });
	app.getMask.mockResolvedValue({ personal: false, terms: ['Orion'] });
	app.getSites.mockResolvedValue({ strict: false, hosts: ['example.com'] });
	app.getKeepLess.mockResolvedValue(false);
	app.models.mockResolvedValue([]);
	Object.assign(window, { app, provider: { getModelProviders: jest.fn().mockResolvedValue([]) } });
});

it('turns the app lock off only with its passphrase', async () => {
	const user = await open();
	await waitFor(() => expect(toggle(labels.lock.title)).toBeChecked());
	await user.click(toggle(labels.lock.title));
	const dialog = await screen.findByRole('dialog', { name: labels.lock.checkTitle });
	expect(app.setLock).not.toHaveBeenCalled();
	app.setLock.mockRejectedValueOnce(new Error('Wrong passphrase.')).mockResolvedValue({ ...lock, enabled: false });
	await user.type(within(dialog).getByLabelText(labels.lock.current), 'wrong{Enter}');
	expect(await within(dialog).findByText('Wrong passphrase.')).toBeInTheDocument();
	expect(app.setLock.mock.calls).toEqual([[{ enabled: false, current: 'wrong' }]]);
});

it('changes one privacy setting and keeps the rest of it', async () => {
	const user = await open();
	app.setMask.mockImplementation(async (next: unknown) => next);
	app.setSites.mockImplementation(async (next: unknown) => next);
	await waitFor(() => expect(toggle(labels.personal.details)).not.toHaveAttribute('aria-disabled', 'true'));
	await user.click(toggle(labels.personal.details));
	await waitFor(() => expect(toggle(labels.personal.details)).toBeChecked());
	await user.click(toggle(labels.sites.strict));
	await waitFor(() => expect(toggle(labels.sites.strict)).toBeChecked());
	expect(app.setMask.mock.calls).toEqual([[{ personal: true, terms: ['Orion'] }]]);
	expect(app.setSites.mock.calls).toEqual([[{ strict: true, hosts: ['example.com'] }]]);
});

it('stays off and says why when encryption could not be turned on', async () => {
	const user = await open();
	app.setVault.mockRejectedValue(new Error('The keychain is locked.'));
	await waitFor(() => expect(toggle(labels.encryption.title)).not.toHaveAttribute('aria-disabled', 'true'));
	await user.click(toggle(labels.encryption.title));
	expect(await screen.findByText('The keychain is locked.')).toBeInTheDocument();
	expect(toggle(labels.encryption.title)).not.toBeChecked();
});

it('cannot turn on what this computer or its models do not have', async () => {
	app.getVault.mockResolvedValue({ enabled: false, available: false });
	await open();
	expect(await screen.findByText(labels.encryption.unavailable)).toBeInTheDocument();
	expect(toggle(labels.encryption.title)).toHaveAttribute('aria-disabled', 'true');
	expect(screen.queryByRole('switch', { name: labels.keep.ask })).not.toBeInTheDocument();
});

it('offers to have less kept when a model can be asked for it', async () => {
	app.models.mockResolvedValue([{ type: 'llm', metadata: { keepLess: { store: false } } }]);
	app.setKeepLess.mockResolvedValue(true);
	const user = await open();
	await user.click(await screen.findByRole('switch', { name: labels.keep.ask }));
	expect(app.setKeepLess.mock.calls).toEqual([[true]]);
	await waitFor(() => expect(toggle(labels.keep.ask)).toBeChecked());
});
