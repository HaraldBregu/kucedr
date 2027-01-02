import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type { RagConfiguration } from '../../../../src/shared/rag_types';
import type { RagMirror, VectorStore } from '../../../../src/main/agent/knowledge/rag/types';

const getRagConfiguration = jest.fn();
const writeRagManifest = jest.fn();
const getProvider = jest.fn();
jest.mock('../../../../src/main/agent/knowledge/rag/rag_store', () => ({ getRagConfiguration }));
jest.mock('../../../../src/main/agent/knowledge/rag/rag_manifest', () => ({
	writeRagManifest,
	readRagManifest: jest.fn(),
}));
jest.mock('../../../../src/main/settings_store', () => ({ getProvider }));
const vectorScriptKey = jest.fn();
jest.mock('../../../../src/main/database/vector_keys', () => ({ vectorScriptKey }));
jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/openai',
			plugin: { id: 'openai', name: 'OpenAI' },
			manifest: {
				providerId: 'openai',
				providerName: 'OpenAI',
				models: [
					{
						id: 'text-embedding-3-small',
						name: 'Text Embedding 3 Small',
						type: 'embedding-model',
						authentication: 'api-key',
						url: 'https://api.openai.com/v1',
						location: 'remote',
					},
				],
			},
		},
	],
}));

import { indexRag } from '../../../../src/main/agent/knowledge/rag/rag_index';
import { authorizeRagDisclosure } from '../../../../src/main/agent/knowledge/rag/disclosure';
import { SqliteVectorStore } from '../../../../src/main/agent/knowledge/rag/sqlite';
import { ragLocation } from '../../../../src/main/agent/knowledge/rag/rag_location';
import { readRagManifest } from '../../../../src/main/agent/knowledge/rag/rag_manifest';

const embed = jest.fn();
const upload = jest.fn();
const discard = jest.fn();
const mirror: RagMirror = { upload, discard };
const publish = jest.fn();
const reusable = jest.fn();
const vectors: VectorStore = {
	getIndex: jest.fn(),
	getReusableSource: reusable,
	reusable: jest.fn(),
	source: jest.fn(),
	publish,
	search: jest.fn(),
	keyword: jest.fn(),
	chunks: jest.fn(),
	around: jest.fn(),
	summary: jest.fn(),
	exportIndex: jest.fn(),
	purge: jest.fn(),
	close: jest.fn(),
};
let root: string;
let configuration: RagConfiguration;

beforeEach(async () => {
	jest.resetAllMocks();
	root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'kucedr-rag-index-')));
	await writeFile(path.join(root, 'guide.md'), '# Guide');
	getProvider.mockReturnValue({ apiKey: 'synthetic-embedding-account' });
	vectorScriptKey.mockReturnValue('synthetic-mirror-account');
	configuration = authorizeRagDisclosure({
		enabled: true,
		indexName: 'knowledge-base',
		databaseId: 'vector-db',
		databaseProviderId: 'script',
		embeddingProviderId: 'openai',
		embeddingModelId: 'text-embedding-3-small',
		embeddingConsent: { providerId: 'openai', modelId: 'text-embedding-3-small', version: 1 },
		mirrorConsent: { indexName: 'knowledge-base', version: 1 },
		folders: [root],
		scheduleEnabled: false,
		cronExpression: '0 3 * * *',
	});
	getRagConfiguration.mockImplementation(() => configuration);
	embed.mockImplementation(async (input) => ({
		providerId: input.providerId,
		modelId: input.modelId,
		dimensions: 2,
		embeddings: input.texts.map(() => [0.1, 0.2]),
	}));
	upload.mockResolvedValue(undefined);
	discard.mockResolvedValue(undefined);
});
afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

it('publishes locally only after the authorized mirror finishes', async () => {
	await expect(
		indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors, mirror })
	).resolves.toMatchObject({ files: 1, vectors: 1 });
	const publication = publish.mock.calls[0][0];
	expect(upload).toHaveBeenCalledWith(
		'knowledge-base',
		publication.generation,
		2,
		expect.arrayContaining([
			expect.objectContaining({ text: expect.stringMatching(/# Guide$/), vector: [0.1, 0.2] }),
		]),
		expect.any(AbortSignal)
	);
	expect(writeRagManifest).toHaveBeenCalledWith(
		expect.objectContaining({ activeNamespace: publication.generation })
	);
	expect(discard).not.toHaveBeenCalled();
});

it('blocks indexing before document export when the database selection is removed', async () => {
	configuration.databaseProviderId = '';
	configuration.databaseId = '';
	await expect(
		indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors, mirror })
	).rejects.toThrow('Select a vector database');
	expect(embed).not.toHaveBeenCalled();
	expect(upload).not.toHaveBeenCalled();
	expect(publish).not.toHaveBeenCalled();
});

it.each(['embedding', 'mirror', 'account', 'model', 'index'])(
	'blocks unapproved or changed %s disclosure before any export',
	async (change) => {
		if (change === 'embedding')
			configuration.embeddingConsent = { providerId: 'openai', modelId: 'text-embedding-3-small' };
		if (change === 'mirror') configuration.mirrorConsent = null;
		if (change === 'account') getProvider.mockReturnValue({ apiKey: 'different-account' });
		if (change === 'model') configuration.embeddingModelId = 'changed-model';
		await expect(
			indexRag([root], change === 'index' ? 'changed-index' : 'knowledge-base', {
				embeddings: { embed },
				vectors,
				mirror,
			})
		).rejects.toThrow(change === 'index' ? /Select the Knowledge index/ : /Confirm/);
		expect(embed).not.toHaveBeenCalled();
		expect(upload).not.toHaveBeenCalled();
		expect(publish).not.toHaveBeenCalled();
	}
);

it.each([
	'{"api_key":"abcdefghijklmnopqrstuvwxyz123456"}',
	'sk-abcdefghijklmnopqrstuvwxyz123456',
	'-----BEGIN PRIVATE KEY-----',
	'Authorization: Bearer syntheticcredential1234',
])('skips synthetic secrets before export', async (content) => {
	await writeFile(path.join(root, 'guide.md'), content);
	await expect(
		indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors, mirror })
	).resolves.toMatchObject({ files: 0, skippedReasons: { credential: 1 } });
	expect(embed).not.toHaveBeenCalled();
	expect(upload).not.toHaveBeenCalled();
});

it('reads nested and extensionless text while excluding binary content', async () => {
	await mkdir(path.join(root, 'nested'));
	await writeFile(path.join(root, 'nested', 'README'), 'Nested notes');
	await writeFile(path.join(root, 'binary'), Buffer.from([0, 255]));
	await expect(
		indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors, mirror })
	).resolves.toMatchObject({ files: 2, vectors: 2 });
});

it('cleans only the current failed staging namespace and keeps the published index untouched', async () => {
	upload.mockRejectedValue(new Error('partial upload failed'));
	await expect(
		indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors, mirror })
	).rejects.toThrow('partial upload failed');
	expect(discard).toHaveBeenCalledWith(
		'knowledge-base',
		upload.mock.calls[0][1],
		expect.any(AbortSignal)
	);
	expect(publish).not.toHaveBeenCalled();
	expect(writeRagManifest).not.toHaveBeenCalled();
});

it('cleans a cancelled upload using a fresh cleanup signal', async () => {
	const controller = new AbortController();
	upload.mockImplementation(async () => controller.abort(new Error('cancelled')));
	await expect(
		indexRag([root], 'knowledge-base', {
			embeddings: { embed },
			vectors,
			mirror,
			signal: controller.signal,
		})
	).rejects.toThrow('cancelled');
	expect(discard.mock.calls[0][2].aborted).toBe(false);
	expect(publish).not.toHaveBeenCalled();
});

it('does not remove a successfully published generation when manifest persistence fails', async () => {
	writeRagManifest.mockImplementation(() => {
		throw new Error('disk full');
	});
	await expect(
		indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors, mirror })
	).rejects.toThrow('disk full');
	expect(publish).toHaveBeenCalled();
	expect(discard).not.toHaveBeenCalled();
});

it('stops when consent is revoked between embedding batches and publication', async () => {
	embed.mockImplementation(async () => {
		configuration.mirrorConsent = null;
		return { providerId: 'openai', modelId: 'text-embedding-3-small', dimensions: 2, embeddings: [[1, 2]] };
	});
	await expect(
		indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors, mirror })
	).rejects.toThrow('Confirm remote vector database');
	expect(upload).not.toHaveBeenCalled();
});

it('indexes into explicit local SQLite without uploading to a remote database', async () => {
	configuration = {
		...configuration,
		databaseProviderId: 'local',
		databaseId: 'sqlite',
		mirrorConsent: null,
	};
	await expect(
		indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors, mirror })
	).resolves.toMatchObject({ files: 1, vectors: 1 });
	expect(upload).not.toHaveBeenCalled();
	expect(discard).not.toHaveBeenCalled();
	expect(publish).toHaveBeenCalled();
});

it('reuses unchanged source vectors and removes deleted files from the next local generation', async () => {
	configuration = {
		...configuration,
		databaseProviderId: 'local',
		databaseId: 'sqlite',
		mirrorConsent: null,
	};
	const store = new SqliteVectorStore(':memory:');
	try {
		await writeFile(path.join(root, 'notes.md'), 'Some notes');
		await indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors: store });
		expect(embed).toHaveBeenCalledTimes(1);
		await indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors: store });
		expect(embed).toHaveBeenCalledTimes(1);
		await writeFile(path.join(root, 'guide.md'), 'Updated guide');
		await rm(path.join(root, 'notes.md'));
		await indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors: store });
		expect(embed).toHaveBeenCalledTimes(2);
		expect(store.exportIndex('knowledge-base')?.records.map((record) => record.text)).toEqual([
			expect.stringMatching(/Updated guide$/),
		]);
	} finally {
		store.close();
	}
});

it('does not publish after sources change during embedding', async () => {
	embed.mockImplementationOnce(async () => {
		configuration = { ...configuration, folders: ['/different-source'] };
		return { providerId: 'openai', modelId: 'text-embedding-3-small', dimensions: 2, embeddings: [[1, 2]] };
	});
	await expect(
		indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors, mirror })
	).rejects.toThrow('Knowledge settings changed');
	expect(upload).not.toHaveBeenCalled();
	expect(publish).not.toHaveBeenCalled();
});

it.each([
	[0, 0],
	[NaN, 1],
	[Infinity, 1],
	[1e100, 1],
])('rejects unusable vector %j before publication', async (...vector) => {
	embed.mockResolvedValue({
		providerId: 'openai',
		modelId: 'text-embedding-3-small',
		dimensions: 2,
		embeddings: [vector],
	});
	await expect(
		indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors, mirror })
	).rejects.toThrow(/Invalid/);
	expect(upload).not.toHaveBeenCalled();
	expect(publish).not.toHaveBeenCalled();
});

it('deletes the copy on the remote database before the local index once no file is left', async () => {
	const store = new SqliteVectorStore(':memory:');
	const run = () => indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors: store, mirror });
	try {
		await run();
		const generation = upload.mock.calls[0][1];
		await rm(path.join(root, 'guide.md'));
		discard.mockRejectedValueOnce(new Error('unreachable'));
		await expect(run()).rejects.toThrow('unreachable');
		expect(store.getIndex('knowledge-base')).toMatchObject({ generation });
		await expect(run()).resolves.toMatchObject({ files: 0, vectors: 0 });
		expect(discard.mock.calls.map(([index, namespace]) => [index, namespace])).toEqual([
			['knowledge-base', generation],
			['knowledge-base', generation],
		]);
		expect(store.getIndex('knowledge-base')).toBeUndefined();
	} finally {
		store.close();
	}
});

it.each([true, false])('deletes what the index kept under an earlier name (files left: %s)', async (left) => {
	const store = new SqliteVectorStore(':memory:');
	const run = () => indexRag([root], configuration.indexName, { embeddings: { embed }, vectors: store, mirror });
	const file = path.join(ragLocation(), 'index-knowledge-base.json');
	try {
		await run();
		const manifest = writeRagManifest.mock.calls[0][0];
		await writeFile(file, JSON.stringify(manifest));
		jest.mocked(readRagManifest).mockImplementation((name) => (name === 'knowledge-base' ? manifest : undefined));
		configuration = authorizeRagDisclosure({
			...configuration,
			indexName: 'second-name',
			mirrorConsent: { indexName: 'second-name', version: 1 },
		});
		if (!left) await rm(path.join(root, 'guide.md'));
		await run();
		expect(store.getIndex('knowledge-base')).toBeUndefined();
		expect(existsSync(file)).toBe(false);
		expect(Boolean(store.getIndex('second-name'))).toBe(left);
	} finally {
		store.close();
		await rm(file, { force: true });
	}
});

it('clears local evidence when the last source file is deleted after a successful scan', async () => {
	configuration = {
		...configuration,
		databaseProviderId: 'local',
		databaseId: 'sqlite',
		mirrorConsent: null,
	};
	const store = new SqliteVectorStore(':memory:');
	try {
		await indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors: store });
		await rm(path.join(root, 'guide.md'));
		await expect(
			indexRag([root], 'knowledge-base', { embeddings: { embed }, vectors: store })
		).resolves.toMatchObject({ files: 0, vectors: 0 });
		expect(store.getIndex('knowledge-base')).toBeUndefined();
		expect(store.search('knowledge-base', [1, 2], 5)).toEqual([]);
	} finally {
		store.close();
	}
});
