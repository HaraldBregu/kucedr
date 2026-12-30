import type { MemoryService } from '../../shared/memory_types';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AgentSessionSummary } from '../../shared/agent_types';
import type {
	DataExportResult,
	DataPurgePreview,
	DataPurgeResult,
	DataScope,
	StorageUsage,
} from '../../shared/data_types';
import type { Config } from '../agent/types';
import { botMemory } from '../bots/memory';
import { workspaceBots } from '../bots/workspace';
import { memoryPath } from '../memory/path';
import { MEMORY_FILE } from '../memory/path';
import { sessionPath } from '../agent/session';
import { purgeRagManifest } from '../agent/knowledge/rag';
import { getRagConfiguration } from '../agent/knowledge/rag/rag_store';
import type { VectorPublication } from '../agent/knowledge/rag/types';
import { ragVectorStore } from '../agent/knowledge/rag/vector';
import { DataArchive, type DataArchiveFile } from './data_archive';
import { purgeRemoteRagNamespaces } from './data_purge_remote';
import { unseal } from '../vault/unseal';
import { isLocalRagDatabase } from '../../shared/rag_database';
import { ragJob } from '../agent/knowledge/rag/job';
import { userDataLocation } from '../shared/user_data_location';
import { readStorageUsage } from './storage_usage';
import { without } from './without';
import { settingsLocation } from '../shared/settings_location';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { listBots } from '../bots/list';
import { currentWorkspace } from '../workspaces/current';
import { readWorkspaces } from '../workspaces/read';
import { withinWorkspace } from '../workspaces/within';
import { phrase } from '../phrase';

// The vault key stays on the machine: it never leaves in an export.
const PRIVATE_SETTINGS = ['vault.json', 'mask.json', 'lock.json', 'picked-files.json', 'worktrees.json'];

interface AgentDataPort {
	memory?: Pick<MemoryService, 'clear'>;
	config: Config;
	listSessions(category: 'all'): AgentSessionSummary[];
	deleteSession(sessionId: string): Promise<void>;
}

interface PendingPurge {
	scopeHash: string;
	preview: DataPurgePreview;
}

export class DataController {
	private readonly pendingPurges = new Map<string, PendingPurge>();

	constructor(private readonly agent: AgentDataPort) {}

	getStorageUsage(): Promise<StorageUsage> {
		return readStorageUsage(userDataLocation());
	}

	listScopes(): DataScope[] {
		const scopes: DataScope[] = [{ kind: 'memory' }];
		const sessionIds = this.agent.listSessions('all').map((session) => session.id);
		if (sessionIds.length > 0) scopes.push({ kind: 'sessions', sessionIds });
		const rag = getRagConfiguration();
		const store = ragVectorStore();
		try {
			const index = store.getIndex(rag.indexName);
			if (index) {
				scopes.push({ kind: 'rag', mode: 'local_index', indexName: index.indexName });
				scopes.push({
					kind: 'rag',
					mode: 'local_namespace',
					indexName: index.indexName,
					generation: index.generation,
				});
				if (!isLocalRagDatabase(rag))
					scopes.push({
						kind: 'rag',
						mode: 'remote_namespace',
						indexName: index.indexName,
						generation: index.generation,
					});
			}
			if (!isLocalRagDatabase(rag))
				scopes.push({
					kind: 'rag',
					mode: 'remote_all_namespaces',
					indexName: rag.indexName,
				});
		} finally {
			store.close();
		}
		return scopes;
	}

	async export(scope: DataScope, filePath: string): Promise<DataExportResult> {
		if (
			scope.kind === 'rag' &&
			(scope.mode === 'remote_namespace' || scope.mode === 'remote_all_namespaces')
		) {
			throw new Error('Remote namespaces cannot be exported through the local data archive.');
		}
		const archive = await this.collect(scope);
		const files = archive.files();
		await saveExport(
			filePath,
			scope.kind === 'memory'
				? unseal(Buffer.from(files[0]?.data ?? '', 'base64'))
				: exportPieces({ version: 1, exportedAt: new Date().toISOString(), scope }, files)
		);
		return { scope, filePath, files: files.length, bytes: archive.bytes() };
	}

	async exportAll(filePath: string): Promise<DataExportResult> {
		const archive = new DataArchive();
		const current = this.agent.config.workspace.id;
		const workspaces = readWorkspaces();
		const cases = workspaces.filter((record) => record.sealed && record.id !== current);
		for (const id of [
			DEFAULT_WORKSPACE,
			...workspaces.filter((record) => !cases.includes(record)).map((record) => record.id),
		])
			await withinWorkspace(id, () => this.addWorkspace(archive));
		const sealed = cases.map((record) => record.id);
		const own = [
			...sealed,
			...listBots().flatMap((bot) => (bot.workspace && sealed.includes(bot.workspace) ? [bot.id] : [])),
		];
		const pictures = cases.map((record) => record.image);
		await archive.addTree(
			settingsLocation(),
			'settings',
			(name) =>
				PRIVATE_SETTINGS.includes(name) || pictures.includes(name) || own.some((id) => name.includes(id)),
			(name, content) => without(name, content, own)
		);
		await archive.addTree(path.join(userDataLocation(), 'providers'), 'providers');
		const scope = { kind: 'all' } as const;
		const files = archive.files();
		await saveExport(
			filePath,
			exportPieces(
				{ version: 1, exportedAt: new Date().toISOString(), scope, remoteDataIncluded: false },
				files
			)
		);
		return { scope, filePath, files: files.length, bytes: archive.bytes() };
	}

	async previewPurge(scope: DataScope): Promise<DataPurgePreview> {
		const archive =
			scope.kind === 'rag' &&
			(scope.mode === 'remote_namespace' || scope.mode === 'remote_all_namespaces')
				? new DataArchive()
				: await this.collect(scope);
		const confirmationId = randomUUID();
		const preview: DataPurgePreview = {
			confirmationId,
			scope,
			description: describeScope(scope),
			files: archive.files().length,
			bytes: archive.bytes(),
			expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
			remoteDataIncluded:
				scope.kind === 'rag' &&
				(scope.mode === 'remote_namespace' || scope.mode === 'remote_all_namespaces'),
		};
		this.pendingPurges.set(confirmationId, { scopeHash: scopeHash(scope), preview });
		return preview;
	}

	async purge(scope: DataScope, confirmationId: string): Promise<DataPurgeResult> {
		if (scope.kind === 'rag' && ragJob().running)
			throw new Error(
				phrase('purgeWhileIndexing')
			);
		const pending = this.pendingPurges.get(confirmationId);
		this.pendingPurges.delete(confirmationId);
		if (
			!pending ||
			Date.parse(pending.preview.expiresAt) <= Date.now() ||
			pending.scopeHash !== scopeHash(scope)
		) {
			throw new Error(phrase('purgeConfirmation'));
		}

		let remoteNamespacesDeleted = 0;
		if (scope.kind === 'rag') {
			if (scope.mode === 'remote_namespace' || scope.mode === 'remote_all_namespaces') {
				remoteNamespacesDeleted = await purgeRemoteRagNamespaces(
					scope.indexName,
					scope.mode === 'remote_namespace' ? scope.generation : undefined
				);
			} else {
				const store = ragVectorStore();
				try {
					store.purge(
						scope.indexName,
						scope.mode === 'local_namespace' ? scope.generation : undefined
					);
				} finally {
					store.close();
				}
				purgeRagManifest(
					scope.indexName,
					scope.mode === 'local_namespace' ? scope.generation : undefined
				);
			}
		} else if (scope.kind === 'memory') {
			if (!this.agent.memory) throw new Error(phrase('memoryUnavailable'));
			await this.agent.memory.clear();
		} else {
			for (const sessionId of scope.sessionIds) await this.agent.deleteSession(sessionId);
		}

		return {
			scope,
			files: pending.preview.files,
			bytes: pending.preview.bytes,
			remoteDataDeleted:
				scope.kind === 'rag' &&
				(scope.mode === 'remote_namespace' || scope.mode === 'remote_all_namespaces'),
			...(remoteNamespacesDeleted > 0 ? { remoteNamespacesDeleted } : {}),
		};
	}

	private async addWorkspace(archive: DataArchive): Promise<void> {
		const workspace = currentWorkspace();
		for (const session of this.agent.listSessions('all'))
			await archive.addTree(sessionPath(workspace.sessions, session.id), path.join('sessions', session.id));
		const own = workspace.case ? [workspace.id] : [];
		for (const { id } of workspaceBots(workspace.id)) {
			const kept = path.join('memory', ...own, 'bots', id);
			await archive.addFile(memoryPath(botMemory(workspace, id)), path.join(kept, MEMORY_FILE));
			await archive.addTree(path.join(botMemory(workspace, id).memory, 'notes'), path.join(kept, 'notes'));
		}
		if (workspace.id !== DEFAULT_WORKSPACE && !workspace.case) return;
		await archive.addFile(memoryPath(workspace), path.join('memory', ...own, MEMORY_FILE));
		const store = ragVectorStore();
		try {
			const publication = store.exportIndex(getRagConfiguration().indexName);
			if (publication) archive.addJson(['knowledge', ...own, 'index.json'].join('/'), withoutVectors(publication));
		} finally {
			store.close();
		}
	}

	private async collect(scope: DataScope): Promise<DataArchive> {
		const archive = new DataArchive();
		if (scope.kind === 'rag') {
			if (scope.mode === 'remote_namespace' || scope.mode === 'remote_all_namespaces') {
				return archive;
			}
			const store = ragVectorStore();
			try {
				const publication = store.exportIndex(
					scope.indexName,
					scope.mode === 'local_namespace' ? scope.generation : undefined
				);
				if (publication) archive.addJson('rag/index.json', withoutVectors(publication));
			} finally {
				store.close();
			}
		} else if (scope.kind === 'memory') {
			await archive.addFile(
				memoryPath(this.agent.config.workspace),
				path.join('memory', MEMORY_FILE)
			);
		} else {
			const available = new Set(this.agent.listSessions('all').map((session) => session.id));
			for (const sessionId of scope.sessionIds) {
				if (!available.has(sessionId)) throw new Error(`Assistant session not found: ${sessionId}`);
				await archive.addTree(
					sessionPath(this.agent.config.workspace.sessions, sessionId),
					path.join('sessions', sessionId)
				);
			}
		}
		return archive;
	}
}

function withoutVectors({ records, ...index }: VectorPublication): object {
	return { ...index, records: records.map(({ vector: _, ...record }) => record) };
}

function* exportPieces(head: object, files: readonly DataArchiveFile[]): Iterable<string> {
	yield `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "files": [`;
	for (const [index, file] of files.entries()) yield `${index ? ',' : ''}\n    ${JSON.stringify(file)}`;
	yield '\n  ]\n}\n';
}

async function saveExport(filePath: string, content: Buffer | Iterable<string>): Promise<void> {
	const temporaryFile = `${filePath}.${randomUUID()}.tmp`;
	await fs.mkdir(path.dirname(filePath), { recursive: true });
	try {
		await fs.writeFile(temporaryFile, content, { encoding: 'utf8', mode: 0o600 });
		await fs.rename(temporaryFile, filePath);
	} finally {
		await fs.rm(temporaryFile, { force: true });
	}
}

function scopeHash(scope: DataScope): string {
	return createHash('sha256').update(JSON.stringify(scope)).digest('hex');
}

function describeScope(scope: DataScope): string {
	if (scope.kind === 'memory') return phrase('scopeMemory');
	if (scope.kind === 'sessions') return phrase('scopeSessions', { count: scope.sessionIds.length });
	if (scope.mode === 'local_namespace') {
		return phrase('scopeLocal', { generation: scope.generation, indexName: scope.indexName });
	}
	if (scope.mode === 'remote_namespace') {
		return phrase('scopeRemote', { generation: scope.generation, indexName: scope.indexName });
	}
	if (scope.mode === 'remote_all_namespaces') {
		return phrase('scopeRemoteAll', { indexName: scope.indexName });
	}
	return phrase('scopeLocalAll', { indexName: scope.indexName });
}
