import { EventEmitter } from 'node:events';

const mockApp = Object.assign(new EventEmitter(), {
	commandLine: { hasSwitch: () => true, appendSwitch: jest.fn() },
	getName: () => 'Kucedr',
	isPackaged: false,
	requestSingleInstanceLock: () => true,
	setAsDefaultProtocolClient: jest.fn(),
	userAgentFallback: 'Mozilla/5.0 Chrome/144.0.1 Kucedr/1.0.0 Electron/44.0.0 Safari/537.36',
});
const mockWindows: object[] = [];
jest.mock('electron', () => ({ ...jest.requireActual('../../mocks/electron'), app: mockApp, BrowserWindow: { getAllWindows: () => mockWindows } }));
jest.mock('../../../src/main/runtime', () => ({}));
jest.mock('../../../src/main/backup/recover', () => ({ recoverRestoredCode: jest.fn() }));
jest.mock('../../../src/main/plugins/plugins_recover', () => ({ recoverPluginInstalls: jest.fn() }));
jest.mock('../../../src/main/privacy/launch', () => ({ setStartupProxy: jest.fn() }));
jest.mock('../../../src/main/shared/restrict_user_data', () => ({ restrictUserData: jest.fn() }));
jest.mock('../../../src/main/vpn/setup', () => ({ setupVpn: jest.fn() }));

import '../../../src/main/index';
import { mainWindows } from '../../../src/main/mains';

const createWindow = (more: object = {}) => ({ isDestroyed: () => false, isMinimized: () => true, isVisible: () => false, restore: jest.fn(), show: jest.fn(), focus: jest.fn(), ...more });

it('shows a main window when the app is started again, not a pop-up or another window that came first', () => {
	const [popup, gone, main, other] = [createWindow(), createWindow({ isDestroyed: () => true }), createWindow(), createWindow()];
	for (const window of [gone, main, other]) mainWindows.add(window as never);
	mockWindows.push(popup, gone);
	mockApp.emit('second-instance', {}, ['kucedr']);
	for (const window of [popup, gone]) expect(window.focus).not.toHaveBeenCalled();

	mockWindows.push(main, other);
	mockApp.emit('second-instance', {}, ['kucedr']);
	for (const act of [main.restore, main.show, main.focus]) expect(act).toHaveBeenCalledTimes(1);
	for (const window of [popup, gone, other]) expect(window.show).not.toHaveBeenCalled();
});
