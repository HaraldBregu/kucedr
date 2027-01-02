import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import { SetupPluginsStep } from '../../../src/renderer/src/pages/start/components/SetupPluginsStep';

const plugins = { list: jest.fn(), available: jest.fn(), installCatalog: jest.fn(), setEnabled: jest.fn(), cancelInstall: jest.fn(), remove: jest.fn(), onInstallProgress: jest.fn() };
const onReady = jest.fn();
let progress: (value: { id: string; received: number; total?: number }) => void;
const openai = { id: 'openai', title: 'OpenAI', description: 'Models by OpenAI', version: '1.0.0', author: 'Kucedr', categories: ['llm'] };
const notes = { ...openai, id: 'notes', title: 'Notes', description: 'A notes app', categories: ['apps'] };
const installed = { id: 'openai', name: 'OpenAI', version: '1.0.0', categories: ['llm'], enabled: true, builtIn: false };
const card = (title: string): HTMLElement => screen.getByText(title).closest<HTMLElement>('[data-slot="card"]')!;

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	onReady.mockReset();
	for (const call of Object.values(plugins)) call.mockReset().mockResolvedValue(undefined);
	plugins.list.mockResolvedValue([]);
	plugins.available.mockResolvedValue([notes, openai]);
	plugins.onInstallProgress.mockImplementation((callback: typeof progress) => ((progress = callback), () => undefined));
	Object.assign(window, { plugins });
});

it('goes on only once a plugin with chat models is installed and switched on', async () => {
	const user = userEvent.setup();
	render(<SetupPluginsStep onReady={onReady} />);
	await screen.findByText('Notes');
	plugins.list.mockResolvedValue([{ ...installed, id: 'notes', name: 'Notes', categories: ['apps'] }]);
	await user.click(within(card('Notes')).getByRole('button', { name: 'Install' }));
	await waitFor(() => expect(within(card('Notes')).queryByRole('button', { name: 'Install' })).not.toBeInTheDocument());
	expect(onReady).not.toHaveBeenCalledWith(true);

	plugins.list.mockResolvedValue([installed]);
	await user.click(within(card('OpenAI')).getByRole('button', { name: 'Install' }));
	await waitFor(() => expect(onReady).toHaveBeenLastCalledWith(true));
	expect(plugins.setEnabled).toHaveBeenLastCalledWith('openai', true);
});

it('does not go on with a chat plugin that failed to load or is off', async () => {
	plugins.available.mockResolvedValue([]);
	plugins.list.mockResolvedValue([{ ...installed, error: 'It is broken.' }, { ...installed, id: 'xai', name: 'xAI', enabled: false }]);
	render(<SetupPluginsStep onReady={onReady} />);
	expect(await screen.findByText('It is broken.')).toBeInTheDocument();
	expect(onReady).not.toHaveBeenCalledWith(true);
	plugins.list.mockResolvedValue([{ ...installed, id: 'xai', name: 'xAI' }]);
	await userEvent.setup().click(within(card('xAI')).getByRole('button', { name: 'Enable' }));
	await waitFor(() => expect(onReady).toHaveBeenLastCalledWith(true));
	expect(plugins.setEnabled.mock.calls).toEqual([['xai', true]]);
});

it('says why an install failed, and nothing when it was cancelled', async () => {
	const user = userEvent.setup();
	let fail: (cause: Error) => void = () => undefined;
	plugins.installCatalog.mockImplementation(() => new Promise((_resolve, reject) => (fail = reject)));
	render(<SetupPluginsStep onReady={onReady} />);
	await screen.findByText('OpenAI');
	await user.click(within(card('OpenAI')).getByRole('button', { name: 'Install' }));
	act(() => progress({ id: 'openai', received: 1024, total: 2048 }));
	expect(within(card('OpenAI')).getByRole('status')).toHaveTextContent('1 KB of 2 KB');
	expect(within(card('Notes')).getByRole('button', { name: 'Install' })).toBeDisabled();
	await act(async () => fail(new Error('The signature does not match.')));
	expect(within(card('OpenAI')).getByRole('alert')).toHaveTextContent('Could not install: The signature does not match.');
	expect(plugins.setEnabled).not.toHaveBeenCalled();

	await user.click(within(card('OpenAI')).getByRole('button', { name: 'Try Again' }));
	await user.click(within(card('OpenAI')).getByRole('button', { name: 'Cancel' }));
	expect(plugins.cancelInstall.mock.calls).toEqual([['openai']]);
	await act(async () => fail(new Error('Cancelled.')));
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	expect(within(card('OpenAI')).getByRole('button', { name: 'Install' })).toBeEnabled();
});

it('can be tried again after the catalogue could not be reached', async () => {
	plugins.available.mockRejectedValueOnce(new Error('offline'));
	render(<SetupPluginsStep onReady={onReady} />);
	expect(await screen.findByRole('alert')).toHaveTextContent('Could not load plugins. Check your connection and try again.');
	await userEvent.setup().click(screen.getByRole('button', { name: 'Try Again' }));
	expect(await screen.findByText('OpenAI')).toBeInTheDocument();
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
