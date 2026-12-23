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
import { ragVectorStore } from '../agent/knowledge/rag/vector';
import { DataArchive } from './data_archive';
import { purgeRemoteRagNamespaces } from './data_purge_remote';
import { isLocalRagDatabase } from '../../shared/rag_database';
import { ragJob } from '../agent/knowledge/rag/job';
import { userDataLocation } from '../shared/user_data_location';
import { readStorageUsage } from './storage_usage';
import { settingsLocation } from '../shared/settings_location';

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
		const document = {
			version: 1,
			exportedAt: new Date().toISOString(),
			scope,
			files: archive.files(),
		};
		const content =
			scope.kind === 'memory'
				? Buffer.from(document.files[0]?.data ?? '', 'base64')
				: `${JSON.stringify(document, null, 2)}\n`;
		const temporaryFile = `${filePath}.${randomUUID()}.tmp`;
		await fs.mkdir(path.dirname(filePath), { recursive: true });
		try {
			await fs.writeFile(temporaryFile, content, 'utf8');
			await fs.rename(temporaryFile, filePath);
		} finally {
			await fs.rm(temporaryFile, { force: true });
		}
		return { scope, filePath, files: archive.files().length, bytes: archive.bytes() };
	}

	async exportAll(filePath: string): Promise<DataExportResult> {
		const archive = new DataArchive();
		const { workspace } = this.agent.config;
		await archive.addFile(memoryPath(workspace), path.join('memory', MEMORY_FILE));
		for (const { id } of workspaceBots(workspace.id)) {
			const own = path.join('memory', 'bots', id);
			await archive.addFile(memoryPath(botMemory(workspace, id)), path.join(own, MEMORY_FILE));
			await archive.addTree(path.join(botMemory(workspace, id).memory, 'notes'), path.join(own, 'notes'));
		}
		for (const session of this.agent.listSessions('all')) {
			await archive.addTree(
				sessionPath(this.agent.config.workspace.sessions, session.id),
				path.join('sessions', session.id)
			);
		}
		const rag = getRagConfiguration();
		const store = ragVectorStore();
		try {
			const publication = store.exportIndex(rag.indexName);
			if (publication) archive.addJson('knowledge/index.json', publication);
		} finally {
			store.close();
		}
		await archive.addTree(
			settingsLocation(),
			'settings',
			// The vault key stays on the machine: it never leaves in an export.
			(name) => name === 'vault.json'
		);
		await archive.addTree(path.join(userDataLocation(), 'providers'), 'providers');
		const scope = { kind: 'all' } as const;
		const document = {
			version: 1,
			exportedAt: new Date().toISOString(),
			scope,
			remoteDataIncluded: false,
			files: archive.files(),
		};
		const temporaryFile = `${filePath}.${randomUUID()}.tmp`;
		await fs.mkdir(path.dirname(filePath), { recursive: true });
		try {
			await fs.writeFile(temporaryFile, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
			await fs.rename(temporaryFile, filePath);
		} finally {
			await fs.rm(temporaryFile, { force: true });
		}
		return { scope, filePath, files: archive.files().length, bytes: archive.bytes() };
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
				'Cancel Knowledge indexing or wait for it to finish before purging its data.'
			);
		const pending = this.pendingPurges.get(confirmationId);
		this.pendingPurges.delete(confirmationId);
		if (
			!pending ||
			Date.parse(pending.preview.expiresAt) <= Date.now() ||
			pending.scopeHash !== scopeHash(scope)
		) {
			throw new Error('Purge confirmation is missing, expired, or does not match the scope.');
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
			if (!this.agent.memory) throw new Error('Memory service is unavailable.');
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
				if (publication) archive.addJson('rag/index.json', publication);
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

function scopeHash(scope: DataScope): string {
	return createHash('sha256').update(JSON.stringify(scope)).digest('hex');
}

function describeScope(scope: DataScope): string {
	if (scope.kind === 'memory') return 'all persistent memory facts';
	if (scope.kind === 'sessions') return `${scope.sessionIds.length} selected assistant session(s)`;
	if (scope.mode === 'local_namespace') {
		return `local RAG namespace ${scope.generation} in ${scope.indexName}`;
	}
	if (scope.mode === 'remote_namespace') {
		return `remote vector database namespace ${scope.generation} in ${scope.indexName}`;
	}
	if (scope.mode === 'remote_all_namespaces') {
		return `all Kucedr-owned remote vector database namespaces in ${scope.indexName}`;
	}
	return `all local RAG data in ${scope.indexName}`;
}
