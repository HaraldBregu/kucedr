import type { EventBus } from '../event_bus';
import type { AppRegistry } from '../apps/app_registry';
import type { WindowContextManager } from '../window_context';
import { ScriptsChannels } from '../../shared/ipc_channels_definitions';
import { PLUGIN_SCRIPT_TYPES } from '../../shared/plugin_types';
import * as plugins from '../plugins';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';
import { stageFrame } from '../frames/stage';
import { listRuns, readRunLog, runListeners, stopRun } from '../runs';

export interface ScriptsIpcDependencies {
	windows: WindowContextManager;
	apps: AppRegistry;
}

export class ScriptsIpc implements IpcModule<ScriptsIpcDependencies> {
	readonly name = 'scripts';

	register({ windows, apps }: ScriptsIpcDependencies, eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);

		registerQueryWithEvent(ScriptsChannels.list, (event) => {
			trusted.assert(event);
			return PLUGIN_SCRIPT_TYPES.flatMap((type) => plugins.pluginScripts(type)).map(
				({
					name,
					title,
					description,
					type,
					author,
					metadata,
					inputSchema,
					settings,
					fence,
					height,
					plugin,
				}) => ({
					name,
					title,
					description,
					type,
					...(author && { author }),
					version: metadata.version,
					category: metadata.category,
					...(inputSchema && { inputSchema }),
					...(settings && { settings: settings.inputSchema }),
					...(fence && { fence }),
					height,
					plugin,
				})
			);
		});
		registerQueryWithEvent(
			ScriptsChannels.render,
			(event, name: string, input: unknown, theme: 'light' | 'dark') => {
				trusted.assert(event);
				return plugins.renderPluginScript(name, input, theme === 'dark' ? 'dark' : 'light');
			}
		);
		registerQueryWithEvent(ScriptsChannels.frame, (event, html: string) => {
			trusted.assert(event);
			return stageFrame(html);
		});
		registerQueryWithEvent(ScriptsChannels.getSettings, (event, name: string) => {
			trusted.assert(event);
			return plugins.pluginScriptSettings(name);
		});
		registerCommandWithEvent(
			ScriptsChannels.saveSettings,
			(event, name: string, values: Record<string, string>) => {
				trusted.assert(event);
				if (
					typeof values !== 'object' ||
					values === null ||
					Object.values(values).some((value) => typeof value !== 'string')
				)
					throw new Error('Script settings must be a map of strings.');
				plugins.savePluginScriptSettings(name, values);
			}
		);
		registerQueryWithEvent(ScriptsChannels.runs, (event) => {
			trusted.assert(event);
			return listRuns();
		});
		registerQueryWithEvent(ScriptsChannels.runLog, (event, id: string) => {
			trusted.assert(event);
			return readRunLog(String(id));
		});
		registerCommandWithEvent(ScriptsChannels.stopRun, (event, id: string) => {
			trusted.assert(event);
			return stopRun(String(id));
		});
		runListeners.add(() => eventBus.broadcastToWindows(ScriptsChannels.runsChanged, null));
	}
}
