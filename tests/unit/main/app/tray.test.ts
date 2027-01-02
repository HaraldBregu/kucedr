const buildFromTemplate = jest.fn((template: unknown) => template);
const trayOn = jest.fn();

jest.mock('electron', () => ({
	app: { isPackaged: false, getAppPath: jest.fn(() => process.cwd()) },
	Tray: class {
		on = trayOn;
		setToolTip = jest.fn();
		setContextMenu = jest.fn();
		popUpContextMenu = jest.fn();
		destroy = jest.fn();
	},
	Menu: { buildFromTemplate },
	nativeImage: {
		createFromPath: jest.fn(() => ({
			resize: jest.fn(() => ({ setTemplateImage: jest.fn() })),
			setTemplateImage: jest.fn(),
		})),
	},
}));

jest.mock('../../../../src/main/i18n', () => ({
	loadTranslations: () => ({
		chat: 'Chat',
		voice: 'Voice',
		microphone: 'Microphone',
		microphoneDefault: 'System default',
		quit: 'Quit',
	}),
}));

import { Tray } from '../../../../src/main/tray';

type MenuEntry = {
	label?: string;
	checked?: boolean;
	type?: string;
	submenu?: MenuEntry[];
	click?: () => void;
};

function trayHandler(name: string): () => void {
	const handler = [...trayOn.mock.calls].reverse().find(([event]) => event === name)?.[1];
	if (typeof handler !== 'function') throw new Error(`Tray ${name} handler was not registered.`);
	return handler;
}

it('lists microphone inputs and checks the persisted selection', async () => {
	let selected = 'usb';
	const tray = new Tray({
		onToggleChat: jest.fn(),
		onOpenBots: jest.fn(),
		onOpenTerminal: jest.fn(),
		getFollows: () => false,
		onFollowsChange: jest.fn(),
		onOpenSettings: jest.fn(),
		onQuit: jest.fn(),
		getMicrophoneInputs: async () => [
			{ id: 'built-in', label: 'Built-in microphone' },
			{ id: 'usb', label: 'USB microphone' },
		],
		getMicrophoneInputId: () => selected,
		onMicrophoneInputChange: (inputId) => {
			selected = inputId;
		},
	});

	tray.create();
	trayHandler('right-click')();
	await new Promise(setImmediate);

	const template = buildFromTemplate.mock.calls.at(-1)?.[0] as MenuEntry[];
	const microphone = template.find((entry) => entry.label === 'Microphone');
	expect(microphone?.submenu?.map((entry) => entry.label)).toEqual([
		'System default',
		'Built-in microphone',
		'USB microphone',
	]);
	expect(microphone?.submenu?.find((entry) => entry.label === 'USB microphone')).toMatchObject({
		checked: true,
		type: 'radio',
	});
	microphone?.submenu?.find((entry) => entry.label === 'System default')?.click?.();
	expect(selected).toBe('default');
});

it('toggles the chat on a left click and opens the tray menu on a right click', async () => {
	const onToggleChat = jest.fn();
	const tray = new Tray({
		onToggleChat,
		onOpenBots: jest.fn(),
		onOpenTerminal: jest.fn(),
		getFollows: () => false,
		onFollowsChange: jest.fn(),
		onOpenSettings: jest.fn(),
		onQuit: jest.fn(),
	});

	tray.create();
	const builds = buildFromTemplate.mock.calls.length;
	trayHandler('click')();
	await Promise.resolve();
	await Promise.resolve();
	expect(onToggleChat).toHaveBeenCalledTimes(1);
	expect(buildFromTemplate.mock.calls.length).toBe(builds);

	trayHandler('right-click')();
	await Promise.resolve();
	await Promise.resolve();
	expect(buildFromTemplate.mock.calls.length).toBeGreaterThan(builds);
});
