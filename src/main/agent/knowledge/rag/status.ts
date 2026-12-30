import type { RagStatus } from '../../../../shared/rag_status';
import { ragJob } from './job';
import { getRagNextRun } from './rag_schedule';
import { getRagConfiguration } from './rag_store';
import { ragVectorStore } from './vector';
import { adoptRagManifest } from './adopt';
import { ragService } from './service';
import { identifyRagSource } from './identify';
import { knowledgeRoot } from '../root';
import path from 'node:path';
import { phrase } from '../../../phrase';

export function getRagStatus(): RagStatus {
	const configuration = getRagConfiguration();
	const job = ragJob();
	const store = ragVectorStore();
	try {
		const index = store.getIndex(configuration.indexName);
		const manifest = adoptRagManifest(configuration);
		const sourceStats = index ? store.summary(configuration.indexName).byPath : [];
		let requiresIndexing = Boolean(
			index &&
			(index.providerId !== configuration.embeddingProviderId ||
				index.modelId !== configuration.embeddingModelId)
		);
		if (index && manifest?.activeNamespace === index.generation) {
			try {
				requiresIndexing ||= Boolean(
					(manifest.embeddingRecipient &&
						manifest.embeddingRecipient !== ragService(index.providerId, index.modelId)) ||
					(manifest.folders &&
						JSON.stringify(manifest.folders) !== JSON.stringify(configuration.folders))
				);
			} catch {
				requiresIndexing = true;
			}
		}
		return {
			running: job.running,
			trigger: job.trigger,
			startedAt: job.startedAt,
			finishedAt: job.finishedAt,
			outcome: job.outcome,
			error: job.error,
			result: job.result ? { ...job.result } : null,
			progress: job.progress ? { ...job.progress } : null,
			nextRunAt: getRagNextRun(),
			timezone: configuration.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
			requiresIndexing,
			index: index
				? {
						indexName: index.indexName,
						providerId: index.providerId,
						modelId: index.modelId,
						dimensions: index.dimensions,
						completedAt: index.completedAt,
					}
				: null,
			sources: configuration.folders.map((folder) => {
				const name = path.basename(folder);
				let matching = sourceStats.filter(
					(source) => source.path === name || source.path.startsWith(`${name}${path.sep}`)
				);
				let skipped = job.result?.skippedFiles.filter(
					(file) => file.path === name || file.path.startsWith(`${name}${path.sep}`)
				);
				if (configuration.folders.filter((other) => path.basename(other) === name).length > 1) {
					let root = path.resolve(folder);
					try {
						root = knowledgeRoot(folder);
					} catch {
						// The folder is gone; what was read from it before still counts.
					}
					if (index)
						matching = store
							.files(configuration.indexName)
							.filter((source) => source.sourceId === identifyRagSource(root, source.path.slice(name.length + 1)));
					skipped = skipped?.filter((file) => file.source === root);
				}
				return {
					folder,
					files: new Set(matching.map((source) => source.path)).size,
					chunks: matching.reduce((total, source) => total + source.chunks, 0),
					indexedAt: index?.completedAt ?? null,
					error: skipped?.length ? phrase('knowledgeSkipped', { count: skipped.length }) : job.error,
				};
			}),
		};
	} finally {
		store.close();
	}
}
