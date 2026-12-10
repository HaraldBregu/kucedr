import { listThemes } from '../plugins/themes';
import { getSelectedTheme, setSelectedTheme } from '../settings_store';
import type { PresetSwitch } from './switch';

/** The selected theme as `<plugin id>/<theme id>`, or `null` for the built-in one. */
export const themeSwitch: PresetSwitch = {
	get: () => {
		const selection = getSelectedTheme();
		return selection ? `${selection.pluginId}/${selection.themeId}` : null;
	},
	set: (value) => {
		const [pluginId, themeId] = typeof value === 'string' ? value.split('/') : [];
		setSelectedTheme(pluginId && themeId ? { pluginId, themeId } : null);
	},
	ready: (value) =>
		value === null ||
		listThemes().some((theme) => theme.enabled && `${theme.plugin.id}/${theme.id}` === value),
};
