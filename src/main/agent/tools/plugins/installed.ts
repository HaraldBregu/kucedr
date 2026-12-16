import type { PluginInfo } from '../../../../shared/plugin_types';

// Icons are base64 data URLs: no use to the model, and large.
export function installed({ icon: _icon, iconDark: _iconDark, ...plugin }: PluginInfo): Omit<PluginInfo, 'icon' | 'iconDark'> {
	return plugin;
}
