import { Tray as ElectronTray, nativeImage } from 'electron';
import path from 'node:path';

import { resourceRoot } from './shared/resource_root';

export class BotsTray {
	private tray: ElectronTray | null = null;

	constructor(private readonly onToggle: () => void) {}

	create(): void {
		const icon = nativeImage.createFromPath(path.join(resourceRoot(), 'resources/icons/png/botsTemplate.png'));
		if (process.platform === 'darwin') icon.setTemplateImage(true);

		this.tray = new ElectronTray(icon);
		this.tray.setToolTip('Kucedr Bots');
		this.tray.on('click', () => this.onToggle());
	}

	destroy(): void {
		this.tray?.destroy();
		this.tray = null;
	}

	isCreated(): boolean {
		return this.tray !== null;
	}
}
