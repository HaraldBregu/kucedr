import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { RagConfiguration } from '../../../../src/shared/rag_types';

const getRagConfiguration = jest.fn();
const embed = jest.fn();
jest.mock('../../../../src/main/agent/knowledge/rag/rag_store', () => ({ getRagConfiguration }));
jest.mock('../../../../src/main/agent/knowledge/rag/recipient', () => ({
	ragRecipient: () => 'fixture-recipient',
}));
jest.mock('../../../../src/main/models/embedding/endpoint', () => ({
	embeddingEndpoint: () => ({ url: 'https://embeddings.example/v1' }),
}));
jest.mock('../../../../src/main/settings_store', () => ({ getProvider: jest.fn() }));
jest.mock('../../../../src/main/agent/knowledge/rag/embedding', () => ({
	SelectedEmbeddingProvider: jest.fn(() => ({ embed })),
}));
jest.mock('../../../../src/main/agent/knowledge/rag/scan', () => ({
	scanRag: async (indexName: string, vector: number[], topK: number) => {
		const { SqliteVectorStore } = jest.requireActual('../../../../src/main/agent/knowledge/rag/sqlite');
		const { ragVectorFile } = jest.requireActual('../../../../src/main/agent/knowledge/rag/vector_file');
		const store = new SqliteVectorStore(ragVectorFile());
		try {
			return store.search(indexName, vector, topK);
		} finally {
			store.close();
		}
	},
}));

import { indexRag } from '../../../../src/main/agent/knowledge/rag/rag_index';
import { runRagIndexing } from '../../../../src/main/agent/knowledge/rag/run';
import { getRagStatus } from '../../../../src/main/agent/knowledge/rag/status';
import { knowledgeTool } from '../../../../src/main/agent/tools/knowledge/knowledge';

function configure(folders: string[]): void {
	const configuration: RagConfiguration = {
		enabled: true,
		indexName: 'fixture',
		databaseProviderId: 'local',
		databaseId: 'sqlite',
		embeddingProviderId: 'openai',
		embeddingModelId: 'fixture-model',
		embeddingConsent: {
			providerId: 'openai',
			modelId: 'fixture-model',
			version: 1,
			recipient: 'fixture-recipient',
		},
		mirrorConsent: null,
		folders,
		scheduleEnabled: false,
		cronExpression: '0 3 * * *',
	};
	getRagConfiguration.mockImplementation(() => ({
		...configuration,
		folders: [...folders],
	}));
	embed.mockImplementation(async (input) => ({
		providerId: input.providerId,
		modelId: input.modelId,
		dimensions: 2,
		embeddings: input.texts.map((text: string) =>
			text.toLowerCase().includes('refund') ? [1, 0] : [0, 1]
		),
	}));
}

it('indexes local files and serves evidence through Knowledge across persisted generations', async () => {
	const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'kucedr-knowledge-pipeline-')));
	const sources = path.join(root, 'sources');
	const previousRoot = process.env.KUCEDR_E2E_DATA_ROOT;
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	configure([sources]);
	try {
		await mkdir(sources);
		await writeFile(
			path.join(sources, 'refunds.md'),
			'# Refunds\n\nRequest a refund within thirty days.'
		);
		await writeFile(path.join(sources, 'delivery.md'), '# Delivery\n\nOrders arrive in five days.');
		await expect(indexRag([sources], 'fixture')).resolves.toEqual({ files: 2, vectors: 2, skipped: 0, skippedReasons: {}, skippedFiles: [] });
		await expect(indexRag([sources], 'fixture')).resolves.toEqual({ files: 2, vectors: 2, skipped: 0, skippedReasons: {}, skippedFiles: [] });
		expect(embed).toHaveBeenCalledTimes(1);
		const evidence = JSON.parse(
			(await knowledgeTool.run({ query: 'refund policy', count: 3 })) as string
		);
		expect(evidence).toMatchObject({ abstain: false, limitations: [] });
		expect(evidence.results).toEqual([
			{
				chunkId: expect.any(String),
				path: 'sources/refunds.md',
				lines: '1-3',
				excerpt: '# Refunds\n\nRequest a refund within thirty days.',
			},
		]);
		expect(
			JSON.parse((await knowledgeTool.run({ chunkId: evidence.results[0].chunkId })) as string)
				.results
		).toEqual(evidence.results);
		await rm(path.join(sources, 'refunds.md'));
		await indexRag([sources], 'fixture');
		const removed = JSON.parse(
			(await knowledgeTool.run({ query: 'refund policy' })) as string
		);
		expect(removed).toMatchObject({ abstain: true, results: [] });
		await rm(path.join(sources, 'delivery.md'));
		await expect(indexRag([sources], 'fixture')).resolves.toEqual({ files: 0, vectors: 0, skipped: 0, skippedReasons: {}, skippedFiles: [] });
		const requests = embed.mock.calls.length;
		expect(
			JSON.parse((await knowledgeTool.run({ query: 'refund policy' })) as string)
		).toMatchObject({ abstain: true, results: [] });
		expect(embed).toHaveBeenCalledTimes(requests);
	} finally {
		if (previousRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
		else process.env.KUCEDR_E2E_DATA_ROOT = previousRoot;
		await rm(root, { recursive: true, force: true });
	}
});

it('counts what two folders of the same name gave apart', async () => {
	const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'kucedr-knowledge-names-')));
	const previousRoot = process.env.KUCEDR_E2E_DATA_ROOT;
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	const [mine, theirs] = ['mine', 'theirs'].map((name) => path.join(root, name, 'docs'));
	configure([mine, theirs]);
	try {
		for (const file of [path.join(mine, 'same.md'), path.join(mine, 'other.md'), path.join(theirs, 'same.md')]) {
			await mkdir(path.dirname(file), { recursive: true });
			await writeFile(file, `Written in ${file}.`);
		}
		await symlink(path.join(mine, 'other.md'), path.join(theirs, 'link.md'));
		await runRagIndexing();
		expect(getRagStatus().sources).toMatchObject([
			{ folder: mine, files: 2, chunks: 2, error: null },
			{ folder: theirs, files: 1, chunks: 1, error: expect.stringContaining('1') },
		]);
	} finally {
		if (previousRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
		else process.env.KUCEDR_E2E_DATA_ROOT = previousRoot;
		await rm(root, { recursive: true, force: true });
	}
});
