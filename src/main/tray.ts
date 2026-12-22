import { Tray as ElectronTray, Menu, nativeImage } from 'electron';
import path from 'node:path';

import { loadTranslations } from './i18n';
import { APP_SETTING_DEFAULTS } from '../shared/app_types';
import { resourceRoot } from './shared/resource_root';

interface TrayManagerCallbacks {
	onToggleChat: () => void;
	onOpenBots: () => void;
	onQuit: () => void;
	getMicrophoneInputs?: () => Promise<readonly MicrophoneInput[]>;
	getMicrophoneInputId?: () => string;
	onMicrophoneInputChange?: (inputId: string) => void;
	isComputerUseEnabled: () => boolean;
	onComputerUseChange: (enabled: boolean) => void;
	isComputerHeld: () => boolean;
	onStopComputerUse: () => void;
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
		void this.refreshMicrophoneInputs().then(() => {
			if (process.platform === 'linux') this.buildContextMenu();
		});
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

	private async refreshMicrophoneInputs(): Promise<void> {
		if (!this.callbacks.getMicrophoneInputs) return;
		try {
			this.microphoneInputs = await this.callbacks.getMicrophoneInputs();
		} catch {
			this.microphoneInputs = [];
		}
	}

	private buildContextMenu(): void {
		if (!this.tray) {
			this.contextMenu = null;
			return;
		}
		const m = loadTranslations(this.currentLanguage, 'tray');
		const selectedMicrophoneId = this.callbacks.getMicrophoneInputId?.() ?? 'default';
		const computerHeld = this.callbacks.isComputerHeld();
		const microphoneItems: Electron.MenuItemConstructorOptions[] = [
			{
				label: m.microphoneDefault || 'System default',
				type: 'radio',
				checked: selectedMicrophoneId === 'default',
				click: (): void => {
					this.callbacks.onMicrophoneInputChange?.('default');
					this.buildContextMenu();
				},
			},
			...this.microphoneInputs.map((input) => ({
				label: input.label,
				type: 'radio' as const,
				checked: selectedMicrophoneId === input.id,
				click: (): void => {
					this.callbacks.onMicrophoneInputChange?.(input.id);
					this.buildContextMenu();
				},
			})),
		];

		this.contextMenu = Menu.buildFromTemplate([
			{
				label: m.bots || 'Bots',
				click: () => this.callbacks.onOpenBots(),
			},
			{ type: 'separator' },
			{
				label: m.microphone || 'Microphone',
				submenu: microphoneItems,
			},
			{ type: 'separator' },
			{
				label: m.computerUse || 'Computer use',
				type: 'checkbox',
				checked: this.callbacks.isComputerUseEnabled(),
				click: (item) => this.callbacks.onComputerUseChange(item.checked),
			},
			...(computerHeld
				? [{ label: m.computerUseActive || 'Controlling the computer', enabled: false }]
				: []),
			{
				label: m.stopComputerUse || 'Stop computer use',
				enabled: computerHeld || process.platform === 'linux',
				click: () => this.callbacks.onStopComputerUse(),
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
