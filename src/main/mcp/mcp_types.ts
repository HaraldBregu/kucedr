import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import type {
	OAuthClientInformationFull,
	OAuthTokens,
} from '@modelcontextprotocol/sdk/shared/auth.js';
import type { McpData } from '../../shared/mcp_types';
import type { AgentToolPermission } from '../../shared/agent_tools';

export type McpClient = Client;

export type McpCallResult = {
	content?: unknown;
	structuredContent?: unknown;
	isError?: boolean;
};

export type McpListToolsResult = ReturnType<Client['listTools']>;

export type McpCallToolResult = ReturnType<Client['callTool']>;

export type McpOAuthState = Partial<OAuthClientInformationFull> & {
	tokens?: OAuthTokens;
	tokensClientId?: string;
	codeVerifier?: string;
};

export type McpRecord = McpData & McpOAuthState & { readonly id: string };

export type McpStoredRecord = {
	readonly id: string;
	readonly type: string;
	readonly encryptedSecrets?: string;
	readonly [key: string]: unknown;
};

export type McpStoreSchema = {
	readonly servers: McpStoredRecord[];
	readonly localEnvironments: Record<string, string>;
	readonly installed: string[];
};

export type McpToolCatalogSchema = Record<
	string,
	{
		identity: string;
		tools: Tool[];
		instructions?: string;
		permissions?: Record<string, AgentToolPermission>;
		permissionHashes?: Record<string, string>;
	}
>;

export type McpOAuthStorage = {
	load: () => McpOAuthState;
	save: (state: McpOAuthState) => void;
};

export type McpOAuthProviderParams = {
	serverUrl?: string;
	storage: McpOAuthStorage;
	clientId?: string;
	clientSecret?: string;
	redirectUrl?: string;
	state?: string;
	authorizationParams?: Record<string, string>;
	onRedirect?: (url: URL) => void;
};
