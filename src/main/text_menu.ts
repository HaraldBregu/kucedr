import { Menu, type MenuItemConstructorOptions, type WebContents } from 'electron';
import { loadTranslations } from './i18n';
import { getLanguage } from './settings_store';

export function attachTextMenu(webContents: WebContents): void {
	webContents.on('context-menu', (_event, params) => {
		const words = loadTranslations(getLanguage(), 'menu');
		const hasSelection = params.selectionText.trim().length > 0;
		const template: MenuItemConstructorOptions[] = params.isEditable
			? [
					{ role: 'undo', label: words.undo, enabled: params.editFlags.canUndo },
					{ role: 'redo', label: words.redo, enabled: params.editFlags.canRedo },
					{ type: 'separator' },
					{ role: 'cut', label: words.cut, enabled: params.editFlags.canCut },
					{ role: 'copy', label: words.copy, enabled: params.editFlags.canCopy },
					{ role: 'paste', label: words.paste, enabled: params.editFlags.canPaste },
					{ type: 'separator' },
					{ role: 'selectAll', label: words.selectAll, enabled: params.editFlags.canSelectAll },
				]
			: hasSelection
				? [{ role: 'copy', label: words.copy }, { type: 'separator' }, { role: 'selectAll', label: words.selectAll }]
				: [];
		if (template.length) Menu.buildFromTemplate(template).popup();
	});
}
