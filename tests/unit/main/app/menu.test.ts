import { BrowserWindow, Menu as ElectronMenu } from 'electron';
import { paneWindows } from '../../../../src/main/agent/tools/web/browser/pane';
import { Menu } from '../../../../src/main/menu';
import { getShortcutAccelerator } from '../../../../src/shared/app_types';

jest.mock('@electron-toolkit/utils', () => ({ is: { dev: true } }));
jest.mock('../../../../src/main/i18n', () => ({
	loadTranslations: (_language: string, component: string) =>
		component === 'main'
			? { settings: { shortcuts: { keys: {} } } }
			: {
					apps: 'Apps',
					view: 'View',
					back: 'Back',
					forward: 'Forward',
					toggleFullscreen: 'Toggle Full Screen',
					settings: 'Settings',
					soundFeedback: 'Sound feedback',
				},
}));

type MenuEntry = {
	id?: string;
	label?: string;
	accelerator?: string;
	type?: string;
	role?: string;
	checked?: boolean;
	submenu?: MenuEntry[];
	enabled?: boolean;
	click?: (item?: unknown, window?: unknown, event?: object) => void;
};

describe('application menu', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('provides microphone selection under Settings even without a visible tray', () => {
		const build = ElectronMenu.buildFromTemplate as jest.Mock;
		build.mockImplementation((template: MenuEntry[]) => template);
		const click = jest.fn();
		new Menu({
			onLanguageChange: jest.fn(),
			onNewWindow: jest.fn(),
			getMicrophoneMenu: () => ({ id: 'microphone', submenu: [{ label: 'USB', click }] }),
		}).create();
		const template = build.mock.calls.at(-1)?.[0] as MenuEntry[];
		const settings = template.find((entry) => entry.label === 'Settings');
		settings?.submenu?.find((entry) => entry.id === 'microphone')?.submenu?.[0].click?.();
		expect(click).toHaveBeenCalledTimes(1);
	});

	it('avoids duplicating the native macOS full screen toggle', () => {
		const buildFromTemplate = ElectronMenu.buildFromTemplate as jest.Mock;
		buildFromTemplate.mockImplementation((template: MenuEntry[]) => template);
		new Menu({ onLanguageChange: jest.fn(), onNewWindow: jest.fn() }).create();

		const template = buildFromTemplate.mock.calls.at(-1)?.[0] as MenuEntry[];
		const fullscreen = template.find((entry) => entry.label === 'View')?.submenu
			?.filter((entry) => entry.role === 'togglefullscreen');
		expect(fullscreen).toHaveLength(process.platform === 'darwin' ? 0 : 1);
	});

	it.each([true, false])('toggles feedback sounds from a persisted %s value', (initiallyEnabled) => {
		let enabled = initiallyEnabled;
		const onSoundFeedbackEnabledChange = jest.fn((next: boolean) => {
			enabled = next;
		});
		const buildFromTemplate = ElectronMenu.buildFromTemplate as jest.Mock;
		buildFromTemplate.mockImplementation((template: MenuEntry[]) => template);
		new Menu({
			onLanguageChange: jest.fn(),
			onNewWindow: jest.fn(),
			getSoundFeedbackEnabled: () => enabled,
			onSoundFeedbackEnabledChange,
		}).create();

		const template = buildFromTemplate.mock.calls.at(-1)?.[0] as MenuEntry[];
		const soundFeedback = template.find((entry) => entry.label === 'Settings')?.submenu
			?.find((entry) => entry.id === 'sound-feedback');
		expect(soundFeedback).toMatchObject({
			label: 'Sound feedback',
			type: 'checkbox',
			checked: initiallyEnabled,
		});
		soundFeedback?.click?.();

		expect(onSoundFeedbackEnabledChange).toHaveBeenCalledWith(!initiallyEnabled);
		const updatedTemplate = buildFromTemplate.mock.calls.at(-1)?.[0] as MenuEntry[];
		expect(updatedTemplate.find((entry) => entry.label === 'Settings')?.submenu
			?.find((entry) => entry.id === 'sound-feedback')?.checked).toBe(!initiallyEnabled);
	});

	it('refreshes the sound feedback checkbox from the shared preference', () => {
		let enabled = true;
		const buildFromTemplate = ElectronMenu.buildFromTemplate as jest.Mock;
		buildFromTemplate.mockImplementation((template: MenuEntry[]) => template);
		const menu = new Menu({
			onLanguageChange: jest.fn(),
			onNewWindow: jest.fn(),
			getSoundFeedbackEnabled: () => enabled,
		});
		menu.create();
		enabled = false;
		menu.create();

		const template = buildFromTemplate.mock.calls.at(-1)?.[0] as MenuEntry[];
		expect(template.find((entry) => entry.label === 'Settings')?.submenu
			?.find((entry) => entry.id === 'sound-feedback')?.checked).toBe(false);
	});

	it('keeps the platform new-session shortcut available', () => {
		const onNewWindow = jest.fn();
		const buildFromTemplate = ElectronMenu.buildFromTemplate as jest.Mock;
		buildFromTemplate.mockImplementation((template: MenuEntry[]) => template);
		const menu = new Menu({
			onLanguageChange: jest.fn(),
			onNewWindow,
		});

		menu.create();

		const template = buildFromTemplate.mock.calls[0][0] as MenuEntry[];
		const newWindow = template[process.platform === 'darwin' ? 1 : 0].submenu?.[0];
		expect(newWindow?.accelerator).toBe('CmdOrCtrl+Shift+N');
		newWindow?.click?.();
		expect(onNewWindow).toHaveBeenCalledTimes(1);
	});

	it('offers the entries of the browser where a workspace or the own window of the browser is in front', () => {
		const buildFromTemplate = ElectronMenu.buildFromTemplate as jest.Mock;
		buildFromTemplate.mockImplementation((template: MenuEntry[]) => template);
		const onBrowse = jest.fn();
		let workspace: string | undefined;
		const menu = new Menu({ onLanguageChange: jest.fn(), onNewWindow: jest.fn(), getWindowWorkspace: () => workspace, onBrowse });
		const newTab = (): MenuEntry => {
			menu.create();
			const entries = (buildFromTemplate.mock.calls.at(-1)?.[0] as MenuEntry[]).flatMap((entry) => entry.submenu ?? []);
			return entries.find((entry) => entry.accelerator === getShortcutAccelerator('browserNewTab'))!;
		};
		let focused = false;
		paneWindows.set('one', { isFocused: () => focused } as never);
		try {
			expect(newTab().enabled).toBe(false);
			focused = true;
			expect(newTab().enabled).toBe(true);
			newTab().click?.({}, undefined, {});
			expect(onBrowse).toHaveBeenCalledWith('browserNewTab');
			focused = false;
			workspace = 'one';
			expect(newTab().enabled).toBe(true);
		} finally {
			paneWindows.clear();
		}
	});

	it('provides macOS back and forward navigation shortcuts', () => {
		if (process.platform !== 'darwin') return;

		const goBack = jest.fn();
		const goForward = jest.fn();
		(BrowserWindow.getFocusedWindow as jest.Mock).mockReturnValue({
			webContents: {
				navigationHistory: {
					canGoBack: () => true,
					canGoForward: () => true,
					goBack,
					goForward,
				},
			},
		});
		const buildFromTemplate = ElectronMenu.buildFromTemplate as jest.Mock;
		buildFromTemplate.mockImplementation((template: MenuEntry[]) => template);
		new Menu({
			onLanguageChange: jest.fn(),
			onNewWindow: jest.fn(),
		}).create();

		const template = buildFromTemplate.mock.calls.at(-1)?.[0] as MenuEntry[];
		const view = template.find((entry) => entry.label === 'View')?.submenu;
		const back = view?.find((entry) => entry.accelerator === 'Cmd+[');
		const forward = view?.find((entry) => entry.accelerator === 'Cmd+]');
		back?.click?.();
		forward?.click?.();

		expect(back).toBeDefined();
		expect(forward).toBeDefined();
		expect(goBack).toHaveBeenCalledTimes(1);
		expect(goForward).toHaveBeenCalledTimes(1);
	});
});
