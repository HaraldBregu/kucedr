import { typedInvokeUnwrap, typedOn } from '../shared/ipc_types';
import { PluginsChannels } from '../shared/ipc_channels_definitions';
import type { PluginsApi } from './index.d';

export const plugins: PluginsApi = {
	list: () => {
		return typedInvokeUnwrap(PluginsChannels.list);
	},
	installUrl: (url: string) => {
		return typedInvokeUnwrap(PluginsChannels.installUrl, url);
	},
	available: () => {
		return typedInvokeUnwrap(PluginsChannels.available);
	},
	installCatalog: (id: string) => {
		return typedInvokeUnwrap(PluginsChannels.installCatalog, id);
	},
	cancelInstall: (id: string) => {
		return typedInvokeUnwrap(PluginsChannels.cancelInstall, id);
	},
	onInstallProgress: (callback) => typedOn(PluginsChannels.installProgress, callback),
	remove: (id: string) => {
		return typedInvokeUnwrap(PluginsChannels.remove, id);
	},
	open: (id: string) => {
		return typedInvokeUnwrap(PluginsChannels.open, id);
	},
	setEnabled: (id: string, enabled: boolean) => {
		return typedInvokeUnwrap(PluginsChannels.setEnabled, id, enabled);
	},
	getSettings: (id: string) => {
		return typedInvokeUnwrap(PluginsChannels.getSettings, id);
	},
	saveSettings: (id: string, key: string, value: string | null) => {
		return typedInvokeUnwrap(PluginsChannels.saveSettings, id, key, value);
	},
	traffic: () => {
		return typedInvokeUnwrap(PluginsChannels.traffic);
	},
};
