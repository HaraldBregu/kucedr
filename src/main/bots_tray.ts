import { Tray as ElectronTray, nativeImage } from 'electron';
import path from 'node:path';

import { resourceRoot } from './shared/resource_root';

export class BotsTray {
	private tray: ElectronTray | null = null;

	constructor(private readonly onToggle: () => void) {}

	create(): void {
		const isMac = process.platform === 'darwin';
		const icon = isMac
			? nativeImage.createFromPath(path.join(resourceRoot(), 'resources/icons/mac/botsTemplate.png'))
			: nativeImage.createFromPath(path.join(resourceRoot(), 'resources/bots/dragon.png')).resize({ width: 16, height: 16 });
		if (isMac) icon.setTemplateImage(true);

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
