import { Tray as ElectronTray, Menu, nativeImage } from 'electron';
import path from 'node:path';

import { FOLLOWING_WINDOWS, type FollowingWindow, type Follows } from '../shared/follows';
import { loadTranslations } from './i18n';
import { APP_SETTING_DEFAULTS } from '../shared/app_types';
import { resourceRoot } from './shared/resource_root';

interface TrayManagerCallbacks {
	onToggleChat: () => void;
	onOpenBots: () => void;
	onOpenTerminal: () => void;
	getFollows: (window: FollowingWindow) => boolean;
	onFollowsChange: (follows: Follows) => void;
	onOpenSettings: () => void;
	onQuit: () => void;
	getMicrophoneInputs?: () => Promise<readonly MicrophoneInput[]>;
	getMicrophoneInputId?: () => string;
	onMicrophoneInputChange?: (inputId: string) => void;
}

export interface MicrophoneInput {
	readonly id: string;
	readonly label: string;
}

export class Tray {
	private tray: ElectronTray | null = null;
	private contextMenu: Menu | null = null;
	private currentLanguage: string = APP_SETTING_DEFAULTS.language;
	private callbacks: TrayManagerCallbacks;
	private microphoneInputs: readonly MicrophoneInput[] = [];

	constructor(callbacks: TrayManagerCallbacks) {
		this.callbacks = callbacks;
	}

	create(): void {
		const iconPath =
			process.platform === 'darwin'
				? path.join(resourceRoot(), 'resources/icons/mac/trayTemplate.png')
				: process.platform === 'win32'
					? path.join(resourceRoot(), 'resources/icons/win/icon.ico')
					: path.join(resourceRoot(), 'resources/icons/png/32x32.png');
		const icon = nativeImage.createFromPath(
			iconPath
		).resize({ width: 16, height: 16 });

		if (process.platform === 'darwin') icon.setTemplateImage(true);

		this.tray = new ElectronTray(icon);
		this.tray.setToolTip('Kucedr');

		this.tray.on('click', () => this.callbacks.onToggleChat());
		this.tray.on('right-click', () => this.showContextMenu());

		this.buildContextMenu();
	}

	destroy(): void {
		if (this.tray) {
			this.tray.destroy();
			this.tray = null;
			this.contextMenu = null;
		}
	}

	isCreated(): boolean {
		return this.tray !== null;
	}

	updateLanguage(lng: string): void {
		this.currentLanguage = lng;
		this.buildContextMenu();
	}

	/**
	 * Rebuild the context menu (useful for updating dynamic labels)
	 */
	updateContextMenu(): void {
		if (process.platform === 'linux') void this.refreshMicrophoneInputs().then(() => this.buildContextMenu());
		else this.buildContextMenu();
	}

	private showContextMenu(): void {
		void this.refreshMicrophoneInputs().finally(() => {
			this.buildContextMenu();
			if (this.contextMenu) this.tray?.popUpContextMenu(this.contextMenu);
		});
	}

	async refreshMicrophoneInputs(): Promise<void> {
		if (!this.callbacks.getMicrophoneInputs) return;
		try {
			this.microphoneInputs = await this.callbacks.getMicrophoneInputs();
		} catch {
			this.microphoneInputs = [];
		}
	}

	microphoneMenu(language: string): Electron.MenuItemConstructorOptions {
		const m = loadTranslations(language, 'tray');
		const selected = this.callbacks.getMicrophoneInputId?.() ?? 'default';
		const inputs = [{ id: 'default', label: m.microphoneDefault || 'System default' }, ...this.microphoneInputs];
		return {
			id: 'microphone',
			label: m.microphone || 'Microphone',
			submenu: inputs.map(({ id, label }) => ({
				label,
				type: 'radio' as const,
				checked: selected === id,
				click: (): void => {
					this.callbacks.onMicrophoneInputChange?.(id);
					this.buildContextMenu();
				},
			})),
		};
	}

	private buildContextMenu(): void {
		if (!this.tray) {
			this.contextMenu = null;
			return;
		}
		const m = loadTranslations(this.currentLanguage, 'tray');
		const icon = (name: FollowingWindow): Electron.NativeImage => {
			const image = nativeImage.createFromPath(path.join(resourceRoot(), `resources/icons/${name}.png`));
			if (process.platform === 'darwin') image.setTemplateImage(true);
			return image;
		};
		this.contextMenu = Menu.buildFromTemplate([
			{
				label: m.bots || 'Bots',
				icon: icon('bots'),
				click: () => this.callbacks.onOpenBots(),
			},
			{
				label: m.terminal || 'Terminal',
				icon: icon('terminal'),
				click: () => this.callbacks.onOpenTerminal(),
			},
			{ type: 'separator' },
			this.microphoneMenu(this.currentLanguage),
			{
				label: m.settings || 'Settings',
				submenu: [
					...FOLLOWING_WINDOWS.map((window) => ({
						label: m[`${window}Follows`],
						type: 'checkbox' as const,
						checked: this.callbacks.getFollows(window),
						click: ({ checked }: Electron.MenuItem): void => this.callbacks.onFollowsChange({ window, enabled: checked }),
					})),
					{ type: 'separator' },
					{
						label: m.allSettings || 'All settings…',
						click: () => this.callbacks.onOpenSettings(),
					},
				],
			},
			{ type: 'separator' },
			{
				label: m.quit,
				click: () => this.callbacks.onQuit(),
			},
		]);
		if (process.platform === 'linux') this.tray.setContextMenu(this.contextMenu);
	}
}
