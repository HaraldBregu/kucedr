export interface PluginWorker {
	readonly folder: string;
	readonly stop: () => void;
}

/** The channels and local MCP servers running now, with the folder each works in; one leaves when its process has ended. */
export const pluginWorkers = new Set<PluginWorker>();
