import type { EventBus } from '../event_bus';
import type { AppRegistry } from '../apps/app_registry';
import type { WindowContextManager } from '../window_context';
import { destroyRemovedApps } from '../apps/app_destroy_removed';
import { AppChannels, PluginsChannels } from '../../shared/ipc_channels_definitions';
import * as plugins from '../plugins';
import { configuredPluginSettings } from '../plugins/configured';
import { uninstallPlugin } from '../plugins/uninstall';
import { refreshProviderCatalog } from '../models';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';
import { phrase } from '../phrase';

export interface PluginsIpcDependencies {
	windows: WindowContextManager;
	apps: AppRegistry;
}

export class PluginsIpc implements IpcModule<PluginsIpcDependencies> {
	readonly name = 'plugins';

	register({ windows, apps }: PluginsIpcDependencies, eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		const changed = (): void => {
			plugins.refreshPlugins();
			refreshProviderCatalog();
			eventBus.broadcast(AppChannels.modelsChanged);
			eventBus.broadcast(AppChannels.themesChanged);
			eventBus.emit('plugins:changed', {});
		};
		plugins.watchPlugins(changed);
		eventBus.on('plugins:restored', changed);

		registerQueryWithEvent(PluginsChannels.list, (event) => {
			trusted.assert(event);
			return plugins.listPlugins();
		});
		registerQueryWithEvent(PluginsChannels.traffic, (event) => {
			trusted.assert(event);
			return plugins.pluginTraffic();
		});
		registerCommandWithEvent(PluginsChannels.installUrl, async (event, url: string) => {
			trusted.assert(event);
			const installed = await plugins.downloadPlugin(url);
			changed();
			return installed;
		});
		registerQueryWithEvent(PluginsChannels.available, (event) => {
			trusted.assert(event);
			return plugins.availablePlugins();
		});
		const installs = new Map<string, AbortController>();
		registerCommandWithEvent(PluginsChannels.installCatalog, async (event, id: string) => {
			trusted.assert(event);
			const controller = new AbortController();
			installs.get(id)?.abort();
			installs.set(id, controller);
			let sentAt = 0;
			try {
				const installed = await plugins.installCatalogPlugin(id, {
					signal: controller.signal,
					onProgress: (received, total) => {
						if (Date.now() - sentAt < 100 && received !== total) return;
						sentAt = Date.now();
						if (!event.sender.isDestroyed())
							event.sender.send(PluginsChannels.installProgress, { id, received, total });
					},
				});
				changed();
				return installed;
			} catch (error) {
				if (controller.signal.aborted) throw new Error(phrase('downloadCancelled'), { cause: error });
				throw error;
			} finally {
				if (installs.get(id) === controller) installs.delete(id);
			}
		});
		registerCommandWithEvent(PluginsChannels.cancelInstall, (event, id: string) => {
			trusted.assert(event);
			installs.get(id)?.abort();
		});
		registerCommandWithEvent(PluginsChannels.remove, async (event, id: string) => {
			trusted.assert(event);
			try {
				await uninstallPlugin(id);
			} finally {
				changed();
			}
		});
		registerCommandWithEvent(PluginsChannels.open, (event, id: string) => {
			trusted.assert(event);
			return plugins.openPlugin(id);
		});
		registerCommandWithEvent(PluginsChannels.setEnabled, (event, id: string, enabled: boolean) => {
			trusted.assert(event);
			plugins.setPluginEnabled(id, enabled);
			changed();
			destroyRemovedApps();
		});
		registerQueryWithEvent(PluginsChannels.getSettings, (event, id: string) => {
			trusted.assert(event);
			return configuredPluginSettings(id);
		});
		registerCommandWithEvent(
			PluginsChannels.saveSettings,
			(event, id: string, key: string, value: string | null) => {
				trusted.assert(event);
				if (typeof key !== 'string' || (value !== null && typeof value !== 'string'))
					throw new Error('Invalid plugin setting.');
				plugins.savePluginSettings(id, { [key]: value });
				changed();
			}
		);
	}
}
