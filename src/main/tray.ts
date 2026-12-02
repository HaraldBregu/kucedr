import { Tray as ElectronTray, Menu, nativeImage } from 'electron';
import path from 'node:path';

import { loadTranslations } from './i18n';
import { resourceRoot } from './shared/resource_root';

interface TrayManagerCallbacks {
	onToggleChat: () => void;
	onStartPersona: () => void;
	onHidePersona: () => void;
	onShowPersona: () => void;
	onQuit: () => void;
	isAppVisible: () => boolean;
	isPersonaActive: () => boolean;
	isPersonaVisible: () => boolean;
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
	private currentLanguage = 'en';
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

		this.tray.on('click', () => this.showContextMenu());
		this.tray.on('right-click', () => this.showContextMenu());

		this.buildContextMenu();
		void this.refreshMicrophoneInputs();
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
		this.buildContextMenu();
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
		const isVisible = this.callbacks.isAppVisible();
		const personaActive = this.callbacks.isPersonaActive();
		const personaVisible = this.callbacks.isPersonaVisible();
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
				label: m.chat || 'Chat',
				type: 'checkbox',
				checked: isVisible,
				click: () => this.callbacks.onToggleChat(),
			},
			{
				label: m.voice || 'Voice',
				type: 'checkbox',
				checked: personaActive && personaVisible,
				click: () =>
					!personaActive
						? this.callbacks.onStartPersona()
						: personaVisible
							? this.callbacks.onHidePersona()
							: this.callbacks.onShowPersona(),
			},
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
				enabled: computerHeld,
				click: () => this.callbacks.onStopComputerUse(),
			},
			{ type: 'separator' },
			{
				label: m.quit,
				click: () => this.callbacks.onQuit(),
			},
		]);
	}
}
