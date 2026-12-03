import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { safeStorage } from 'electron';
import { caseServiceKey } from '../case/services';
import { getMcpServersState, mcpStorePath } from '../mcp/mcp_store_state';
import { pluginsStore } from '../plugins/plugins_store';
import {
	getDatabaseProvidersState,
	getModelProvidersState,
	getSearchEngines,
	providersStore,
	providersStorePath,
} from '../providers/providers_store';
import { userDataLocation } from '../shared/user_data_location';
import { buildWorkspace } from '../workspaces/build';
import { workspacesFile } from '../workspaces/file';
import { readWorkspaces } from '../workspaces/read';

// Shorter values match ordinary text too often to be told apart from a key.
const MIN_LENGTH = 16;
const MCP_TOKENS = ['token', 'client_secret', 'refresh_token', 'tokens'] as const;
const ACCOUNT_TOKENS = ['access_token', 'refresh_token', 'provider_token', 'provider_refresh_token'] as const;

const data = userDataLocation();
const vector = path.join(data, 'providers', 'vector.json');
const coder = path.join(data, 'coder', 'credentials.json');
const account = path.join(data, 'settings', 'account.json');
const FILES = [providersStorePath, mcpStorePath, pluginsStore.path, vector, coder, account, workspacesFile()];

let cache: { stamp: string; cases: string[]; values: string[] } | undefined;

// The keys and tokens the app stores: provider, storage, search and vector keys, the ones entered
// on a plugin page, connector tokens, Coder keys, the account session and each case's service
// keys, read again whenever one of their files changes. A store that cannot be opened adds
// nothing. Connector environment values are left out: they hold paths and settings as often as
// secrets.
export function storedSecrets(): string[] {
	const stamp = (files: string[]): string =>
		files.map((file) => statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0).join(':');
	if (cache?.stamp === stamp([...FILES, ...cache.cases])) return cache.values;
	const workspaces = readWorkspaces()
		.filter((workspace) => workspace.sealed)
		.map((workspace) => buildWorkspace(workspace.id, data, workspace.folder, true));
	const cases = workspaces.map((workspace) => path.join(workspace.case ?? '', 'services.json'));
	const next = stamp([...FILES, ...cases]);
	const values = new Set<string>();
	const add = (value: unknown): void => {
		if (typeof value === 'string') {
			if (value.length >= MIN_LENGTH && !/\s/.test(value)) values.add(value);
		} else if (value && typeof value === 'object') for (const item of Object.values(value)) add(item);
	};
	const open = (value: unknown): unknown => {
		try {
			return typeof value === 'string' ? safeStorage.decryptString(Buffer.from(value, 'base64')) : undefined;
		} catch {
			return undefined;
		}
	};
	const read = (file: string): Record<string, unknown> => {
		try {
			return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
		} catch {
			return {};
		}
	};
	for (const provider of [...getModelProvidersState(), ...getDatabaseProvidersState(), ...getSearchEngines()])
		add(provider.apiKey);
	for (const server of getMcpServersState())
		for (const key of MCP_TOKENS) add((server as unknown as Record<string, unknown>)[key]);
	for (const storage of providersStore.get('storage')) {
		add(open(storage.encryptedSecretAccessKey));
		add(open(storage.encryptedPassphrase));
	}
	for (const secrets of [...Object.values(pluginsStore.get('secrets')), read(vector).keys, read(coder)])
		for (const value of Object.values(secrets ?? {})) add(open(value));
	for (const value of Object.values(read(account).values ?? {})) {
		try {
			const session = JSON.parse(String(open(value))) as Record<string, unknown>;
			for (const key of ACCOUNT_TOKENS) add(session[key]);
		} catch {
			continue;
		}
	}
	const cases = readWorkspaces()
		.filter((workspace) => workspace.sealed)
		.map((record) => buildWorkspace(record.id, data, record.folder, true));
	for (const workspace of cases)
		for (const kind of ['screening', 'scanning'] as const) {
			try {
				add(caseServiceKey(workspace, kind).key);
			} catch {
				continue;
			}
		}
	const files = cases.map((workspace) => path.join(workspace.case ?? '', 'services.json'));
	cache = { stamp: stamp([...FILES, ...files]), cases: files, values: [...values] };
	return cache.values;
}
