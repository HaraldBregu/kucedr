import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { app } from 'electron';
import type { McpData } from '../../shared/mcp_types';
import { pluginWorkers } from '../plugins/plugins_workers';
import type { McpClient } from './mcp_types';
import { buildTransport } from './mcp_client_build_transport';
import { mcpPath } from './mcp_path';

export async function connect(
	id: string,
	data: McpData,
	timeout = 300_000,
	signal?: AbortSignal
): Promise<McpClient> {
	const client = new Client({ name: app.getName(), version: app.getVersion() });
	try {
		const shellPath = data.type === 'stdio' ? await mcpPath() : undefined;
		const transport = buildTransport(id, data, shellPath);
		if (data.type === 'stdio') {
			const worker = { folder: path.resolve(data.cwd ?? ''), stop: () => void client.close().catch(() => {}) };
			pluginWorkers.add(worker);
			client.onclose = () => pluginWorkers.delete(worker);
		}
		await client.connect(transport, { timeout, signal });
		return client;
	} catch (error) {
		await client.close().catch(() => {});
		throw error;
	}
}
