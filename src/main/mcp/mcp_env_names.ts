import type { McpServerInfo } from '../../shared/mcp_types';

// The app window sees which environment variables a stdio server has, never their values.
export function envNames<T extends McpServerInfo>(server: T): T {
	if (server.data.type !== 'stdio' || !server.data.env) return server;
	return {
		...server,
		data: { ...server.data, env: Object.fromEntries(Object.keys(server.data.env).map((key) => [key, ''])) },
	};
}
