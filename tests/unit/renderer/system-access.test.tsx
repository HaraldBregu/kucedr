import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import * as ReactDOM from 'react-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import * as reactI18next from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';

type Access = typeof import('../../../src/renderer/src/pages/settings/components/access');

const app = {
	asksForLocalNetwork: true,
	getMicrophonePermission: jest.fn(),
	requestMicrophonePermission: jest.fn(),
	getCameraPermission: jest.fn(),
	requestCameraPermission: jest.fn(),
	getScreenCapturePermission: jest.fn(),
	requestScreenCapturePermission: jest.fn(),
	requestNotificationPermission: jest.fn(),
	requestLocalNetworkPermission: jest.fn(),
	openSystemPreference: jest.fn(),
	restart: jest.fn(),
};
const asks = [app.requestMicrophonePermission, app.requestCameraPermission, app.requestScreenCapturePermission, app.requestNotificationPermission, app.requestLocalNetworkPermission];
const getUserMedia = jest.fn();

function show(platform: 'mac' | 'win' | 'linux', props: React.ComponentProps<Access['SystemAccess']> = {}): void {
	let access: Access | undefined;
	jest.isolateModules(() => {
		jest.doMock('react', () => React);
		jest.doMock('react/jsx-runtime', () => jsxRuntime);
		jest.doMock('react-dom', () => ReactDOM);
		jest.doMock('react-i18next', () => reactI18next);
		jest.doMock('../../../src/renderer/src/lib/platform', () => ({ platform, IS_MAC: platform === 'mac' }));
		access = jest.requireActual<Access>('../../../src/renderer/src/pages/settings/components/access');
	});
	const { SystemAccess } = access!;
	render(<SystemAccess {...props} />);
}
const status = (systemStatus: string): Promise<{ systemStatus: string }> => Promise.resolve({ systemStatus });

beforeAll(async () => {
	await i18n.use(reactI18next.initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	for (const call of Object.values(app)) if (typeof call !== 'boolean') call.mockReset().mockResolvedValue(undefined);
	getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [] });
	app.asksForLocalNetwork = true;
	app.getMicrophonePermission.mockImplementation(() => status('not-determined'));
	app.getCameraPermission.mockImplementation(() => status('granted'));
	app.getScreenCapturePermission.mockImplementation(() => status('denied'));
	Object.assign(window, { app });
	Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
});

it('asks the system for nothing until a button is pressed, and then only for that one', async () => {
	const user = userEvent.setup();
	app.requestMicrophonePermission.mockImplementation(() => status('granted'));
	show('mac', { folders: true });
	const allow = await screen.findByRole('button', { name: 'Allow… Microphone' });
	for (const ask of asks) expect(ask).not.toHaveBeenCalled();
	expect(screen.getAllByText('Allowed')).toHaveLength(1);
	await user.click(allow);
	await waitFor(() => expect(screen.getAllByText('Allowed')).toHaveLength(2));
	expect(asks.map((ask) => ask.mock.calls.length)).toEqual([1, 0, 0, 0, 0]);
});

it('opens the system settings for what was refused, because the system asks only once', async () => {
	const user = userEvent.setup();
	app.getMicrophonePermission.mockImplementation(() => status('denied'));
	show('mac');
	await user.click(await screen.findByRole('button', { name: 'Open System Settings Microphone' }));
	expect(app.openSystemPreference).toHaveBeenCalledWith('Microphone');
	expect(app.requestMicrophonePermission).not.toHaveBeenCalled();
	expect(screen.getByText('Blocked')).toBeInTheDocument();
});

it('offers no button for what the administrator of the Mac blocks', async () => {
	app.getMicrophonePermission.mockImplementation(() => status('restricted'));
	show('mac');
	expect(await screen.findByText('The administrator of this Mac or its parental controls block it. Kucedr cannot ask for it.')).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: /Microphone/ })).not.toBeInTheDocument();
});

it('asks for the screen once, then points to the settings and offers to reopen', async () => {
	const user = userEvent.setup();
	app.requestScreenCapturePermission.mockImplementation(() => status('denied'));
	show('mac');
	await user.click(await screen.findByRole('button', { name: 'Allow… Screen Recording' }));
	await user.click(await screen.findByRole('button', { name: 'Open System Settings Screen Recording' }));
	expect(app.requestScreenCapturePermission).toHaveBeenCalledTimes(1);
	expect(app.openSystemPreference).toHaveBeenCalledWith('ScreenCapture');
	expect(app.restart).not.toHaveBeenCalled();
	await user.click(await screen.findByRole('button', { name: 'Reopen Kucedr' }));
	expect(app.restart).toHaveBeenCalledTimes(1);
});

it('reads the state again when the window comes back from the settings', async () => {
	app.getMicrophonePermission.mockImplementation(() => status('denied'));
	show('mac');
	await screen.findByRole('button', { name: 'Open System Settings Microphone' });
	app.getMicrophonePermission.mockImplementation(() => status('granted'));
	act(() => void window.dispatchEvent(new Event('focus')));
	await waitFor(() => expect(screen.queryByRole('button', { name: /Microphone/ })).not.toBeInTheDocument());
});

it('leaves the local network out on a macOS that does not ask for it', async () => {
	app.asksForLocalNetwork = false;
	show('mac');
	expect(await screen.findByText('Notifications')).toBeInTheDocument();
	expect(screen.queryByText('Local Network')).not.toBeInTheDocument();
});

it('has Windows ask for the device itself, with microphone and camera only', async () => {
	const user = userEvent.setup();
	app.requestMicrophonePermission.mockImplementation(() => status('granted'));
	show('win', { folders: true });
	await user.click(await screen.findByRole('button', { name: 'Allow… Microphone' }));
	await waitFor(() => expect(app.requestMicrophonePermission).toHaveBeenCalledTimes(1));
	expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
	for (const name of ['Notifications', 'Screen Recording', 'Local Network', 'Files and folders']) expect(screen.queryByText(name)).not.toBeInTheDocument();
});

it('says why a request failed', async () => {
	const user = userEvent.setup();
	app.requestMicrophonePermission.mockRejectedValue(new Error('No microphone found.'));
	show('mac', { ids: ['microphone'] });
	await user.click(await screen.findByRole('button', { name: 'Allow… Microphone' }));
	expect(await screen.findByText('No microphone found.')).toBeInTheDocument();
	expect(screen.queryByText('Camera')).not.toBeInTheDocument();
});
