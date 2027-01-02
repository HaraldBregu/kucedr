import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { McpServerInfo, McpStdioData } from '../../shared/mcp_types';
import { listLocalMcpServers } from './mcp_local_list';
import { importLocalMcpServers } from './mcp_local_import';
import { readLocalMcpServer } from './mcp_local_read';
import { mcpLocalDiscoveryRoots, mcpLocalRoot } from './mcp_local_root';
import { setLocalMcpEnvironment, setMcpServerInstalled } from './mcp_store_state';
import { localMcpIdentity } from './mcp_local_identity';
import { phrase } from '../phrase';

export function configureLocalMcpServer(
	id: string,
	input: McpStdioData,
	root = mcpLocalRoot()
): McpServerInfo {
	const serverId = id.trim().toLowerCase();
	if (!serverId) throw new Error('Connector ID is required.');
	if (!input || input.type !== 'stdio')
		throw new Error(phrase('mcpStdioOnly'));
	if (typeof input.command !== 'string' || !input.command.trim()) {
		throw new Error(phrase('mcpCommand'));
	}
	if (
		input.args !== undefined &&
		(!Array.isArray(input.args) || input.args.some((item) => typeof item !== 'string'))
	) {
		throw new Error(phrase('mcpArguments'));
	}
	if (
		input.env !== undefined &&
		(!input.env ||
			typeof input.env !== 'object' ||
			Array.isArray(input.env) ||
			Object.values(input.env).some((item) => typeof item !== 'string'))
	) {
		throw new Error(phrase('mcpEnvironment'));
	}
	if (input.cwd !== undefined && typeof input.cwd !== 'string') {
		throw new Error(phrase('mcpCwd'));
	}
	if (
		input.require_approval !== undefined &&
		input.require_approval !== 'always' &&
		input.require_approval !== 'never'
	) {
		throw new Error(phrase('mcpApproval'));
	}
	if (input.defer_loading !== undefined && typeof input.defer_loading !== 'boolean') {
		throw new Error(phrase('mcpDefer'));
	}
	if (input.enabled !== undefined && typeof input.enabled !== 'boolean') {
		throw new Error(phrase('mcpEnabled'));
	}

	const localRoot = path.resolve(root);
	const searchRoots = [localRoot, ...mcpLocalDiscoveryRoots()];
	const discovered = listLocalMcpServers(searchRoots).servers.find(
		(entry) => entry.id === serverId
	);
	if (!discovered?.path) throw new Error(phrase('mcpNoLocal', { id }));
	let server = discovered;
	let serverPath = discovered.path;

	const relativePath = path.relative(localRoot, path.resolve(serverPath));
	const isInstalled =
		relativePath === '' || (!relativePath.startsWith('..') && !path.isAbsolute(relativePath));
	const declared = !existsSync(path.join(serverPath, 'mcp.json'));
	if (declared) {
		serverPath = path.join(localRoot, serverId);
		if (existsSync(path.join(serverPath, 'mcp.json')))
			throw new Error(phrase('mcpLocalExists', { serverId }));
	} else if (!isInstalled) {
		const importResult = importLocalMcpServers([serverPath], root);
		if (importResult.imported.length === 0) {
			throw new Error(
				importResult.skipped[0]?.reason ?? phrase('mcpNotConfigured', { id })
			);
		}
		serverPath = path.resolve(root, server.id);
		server = readLocalMcpServer(serverPath);
	}
	if (server.data.type !== 'stdio')
		throw new Error(phrase('mcpStdioOnly'));
	const serverData = server.data;

	const manifestPath = path.join(serverPath, 'mcp.json');
	const temporaryPath = path.join(serverPath, `.mcp-${randomUUID()}.json`);
	const manifest = declared
		? { cwd: serverData.cwd }
		: (JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>);
	const next = {
		...manifest,
		name: input.name?.trim() || undefined,
		command: input.command.trim(),
		args: input.args ? [...input.args] : undefined,
		env: undefined,
		cwd: input.cwd === serverData.cwd ? manifest.cwd : input.cwd?.trim() || undefined,
		require_approval: isInstalled
			? input.require_approval
			: (input.require_approval ?? 'always'),
		defer_loading: input.defer_loading,
		enabled: input.enabled ?? serverData.enabled,
	};

	mkdirSync(serverPath, { recursive: true });
	try {
		writeFileSync(temporaryPath, `${JSON.stringify(next, null, '\t')}\n`, 'utf8');
		renameSync(temporaryPath, manifestPath);
	} finally {
		if (existsSync(temporaryPath)) rmSync(temporaryPath);
	}

	const configured = readLocalMcpServer(serverPath);
	if (configured.data.type !== 'stdio') throw new Error(phrase('mcpExpectedLocal'));
	// Values left empty, or no env at all, keep what is stored while the program stays the same; a copy made just now has another folder than the plugin's own.
	const identity = localMcpIdentity(configured.data);
	const stored = [serverData, discovered.data].find(
		(data): data is McpStdioData => data.type === 'stdio' && localMcpIdentity(data) === identity
	)?.env;
	const env =
		input.env === undefined
			? stored
			: Object.fromEntries(Object.entries(input.env).map(([key, value]) => [key, value || (stored?.[key] ?? '')]));
	setLocalMcpEnvironment(server.id, identity, env);
	setMcpServerInstalled(server.id, configured.data.enabled !== false);
	return readLocalMcpServer(serverPath);
}
