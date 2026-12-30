import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { createRagMirror } from './mirror';
import { assertRagConsent } from './consent';
import { assertRagCurrent } from './current';
import { validateVector } from './validate';
import { adoptRagManifest } from './adopt';
import { ragRecipient } from './recipient';
import { ragService } from './service';
import { purgeRagManifest } from './rag_manifest_purge';
import { dropRenamedIndexes } from './renamed';
import { isLocalRagDatabase } from '../../../../shared/rag_database';
import type { RagSkipped } from '../../../../shared/rag_status';
import {
	KNOWLEDGE_EMBED_CONCURRENCY,
	KNOWLEDGE_MAX_RECORDS,
	KNOWLEDGE_MAX_VECTOR_VALUES,
	KNOWLEDGE_REQUEST_TIMEOUT_MS,
	KNOWLEDGE_TIMEOUT_MS,
} from '../limits';
import { SelectedEmbeddingProvider } from './embedding';
import { normalizeRagIndexName } from './rag_index_name';
import { collectRagSources } from './source';
import { writeRagManifest } from './rag_manifest';
import { getRagConfiguration } from './rag_store';
import { chunkSpans } from './spans';
import { ragVectorStore } from './vector';
import type {
	RagIndexDependencies,
	RagIndexResult,
	VectorRecord,
	VectorReuse,
	VectorSource,
} from './types';
import { phrase } from '../../../phrase';

const BATCH_SIZE = 64;
const SKIPPED_LISTED = 200;
const VERSION = 'knowledge-chunks-v4';

export async function indexRag(
	folders: readonly string[],
	indexName: string,
	dependencies: RagIndexDependencies = {}
): Promise<RagIndexResult> {
	const selectedIndexName = normalizeRagIndexName(indexName);
	const sources = [...new Set(folders.map((folder) => folder.trim()).filter(Boolean))];
	if (sources.length === 0) throw new Error(phrase('knowledgeChooseFolder'));

	const configuration = getRagConfiguration();
	if (!configuration.enabled) throw new Error(phrase('knowledgeEnableIndex'));
	if (configuration.indexName !== selectedIndexName)
		throw new Error(phrase('knowledgeSelectIndexing'));
	const providerId = configuration.embeddingProviderId.trim();
	const modelId = configuration.embeddingModelId.trim();
	if (!providerId || !modelId) {
		throw new Error(phrase('knowledgeModelFirst'));
	}
	assertRagConsent(configuration, providerId, modelId, selectedIndexName, true);
	const embeddingRecipient = ragService(providerId, modelId);
	const previous = adoptRagManifest(configuration);
	const seed =
		previous?.embeddingRecipient === embeddingRecipient && previous.seed
			? previous.seed
			: embeddingRecipient;

	const mirror = isLocalRagDatabase(configuration)
		? undefined
		: (dependencies.mirror ?? createRagMirror());
	const vectorStore = dependencies.vectors ?? ragVectorStore();
	const embeddingProvider = dependencies.embeddings ?? new SelectedEmbeddingProvider();
	const generation = `kucedr-${randomUUID()}`;
	const timeout = AbortSignal.timeout(KNOWLEDGE_TIMEOUT_MS);
	const signal = dependencies.signal ? AbortSignal.any([dependencies.signal, timeout]) : timeout;
	let uploadStarted = false;
	let published = false;
	let vectorValues = 0;
	const records: VectorRecord[] = [];
	const uploads: VectorRecord[] = [];
	const reused: VectorReuse[] = [];
	const stamps: VectorSource[] = [];
	const known = new Map<string, { fingerprint: string; count: number }>();
	const pending: Omit<VectorRecord, 'vector'>[] = [];
	const sending: Promise<void>[] = [];
	const skipped: RagSkipped[] = [];
	const stamp = `${VERSION}\0${seed}`;
	const active = vectorStore.getIndex(selectedIndexName);
	const concurrency = Math.max(
		1,
		Math.trunc(embeddingProvider.concurrency?.(providerId, modelId) ?? KNOWLEDGE_EMBED_CONCURRENCY)
	);
	let dimensions: number | undefined;
	let indexedFiles = 0;
	let reusedChunks = 0;
	let embedding = 0;
	const result = (vectors: number): RagIndexResult => ({
		files: indexedFiles,
		vectors,
		skipped: skipped.length,
		skippedReasons: skipped.reduce<RagIndexResult['skippedReasons']>(
			(counts, item) => ({ ...counts, [item.reason]: (counts[item.reason] ?? 0) + 1 }),
			{}
		),
		skippedFiles: skipped.slice(0, SKIPPED_LISTED),
	});
	const embedBatch = async (batch: Omit<VectorRecord, 'vector'>[]): Promise<void> => {
		signal.throwIfAborted();
		assertRagConsent(configuration, providerId, modelId, selectedIndexName, true);
		assertRagCurrent(configuration);
		assertRagConsent(getRagConfiguration(), providerId, modelId, selectedIndexName, true);
		const embedded = await embeddingProvider.embed(
			{
				texts: batch.map((record) => record.text),
				inputType: 'document',
				providerId,
				modelId,
			},
			AbortSignal.any([signal, AbortSignal.timeout(KNOWLEDGE_REQUEST_TIMEOUT_MS)])
		);
		signal.throwIfAborted();
		if (embedded.providerId !== providerId || embedded.modelId !== modelId) {
			throw new Error(phrase('knowledgeWrongModel'));
		}
		vectorValues += embedded.embeddings.reduce((count, vector) => count + vector.length, 0);
		if (
			vectorValues > KNOWLEDGE_MAX_VECTOR_VALUES ||
			embedded.dimensions < 1 ||
			embedded.dimensions > 65_536 ||
			embedded.embeddings.length !== batch.length ||
			embedded.embeddings.some(
				(vector) =>
					vector.length !== embedded.dimensions || vector.some((value) => !Number.isFinite(value))
			)
		)
			throw new Error(phrase('knowledgeVectorsInvalid'));
		dimensions ??= embedded.dimensions;
		if (embedded.dimensions !== dimensions) {
			throw new Error(phrase('knowledgeDimensionsChanged'));
		}
		for (const vector of embedded.embeddings) validateVector(vector, dimensions);
		for (const [offset, record] of batch.entries())
			records.push({ ...record, vector: embedded.embeddings[offset] });
	};
	const fits = (count: number, width = dimensions): boolean => {
		const planned = records.length + reusedChunks + embedding + pending.length + count;
		return (
			planned <= KNOWLEDGE_MAX_RECORDS && (!width || planned * width <= KNOWLEDGE_MAX_VECTOR_VALUES)
		);
	};
	const identify = (source: string, file: string): string =>
		createHash('sha256').update(path.resolve(source)).update('\0').update(file).digest('hex');
	const unchanged = (source: string, file: string, size: number, modified: number): boolean => {
		const sourceId = identify(source, file);
		const stored = vectorStore.source(selectedIndexName, sourceId);
		if (stored?.size !== size || stored.modified !== modified || stored.stamp !== stamp)
			return false;
		const count = vectorStore.reusable(
			selectedIndexName,
			sourceId,
			stored.fingerprint,
			providerId,
			modelId
		);
		if (count > 0) known.set(sourceId, { fingerprint: stored.fingerprint, count });
		return count > 0;
	};
	const send = async (batch: Omit<VectorRecord, 'vector'>[]): Promise<void> => {
		embedding += batch.length;
		const task = embedBatch(batch).finally(() => {
			embedding -= batch.length;
		});
		task.catch(() => undefined);
		sending.push(task);
		if (sending.length >= concurrency) await sending.shift();
	};

	try {
		for await (const { source, file, size, modified, segments } of collectRagSources(
			sources,
			skipped,
			signal,
			dependencies.progress,
			unchanged
		)) {
			signal.throwIfAborted();
			const shown = path.join(path.basename(source), file);
			const sourceId = identify(source, file);
			const chunks = (segments ?? []).flatMap((segment) =>
				chunkSpans(segment.text).map((chunk) => ({
					...chunk,
					text: `${shown}${segment.label ? ` · ${segment.label}` : ''}\n\n${chunk.text}`,
				}))
			);
			if (segments && chunks.length === 0) continue;
			const sourceFingerprint = segments
				? createHash('sha256')
						.update(`${VERSION}\0`)
						.update(seed)
						.update('\0')
						.update(shown)
						.update('\0')
						.update(JSON.stringify(segments))
						.digest('hex')
				: (known.get(sourceId)?.fingerprint ?? '');
			const count = segments
				? vectorStore.reusable(selectedIndexName, sourceId, sourceFingerprint, providerId, modelId)
				: (known.get(sourceId)?.count ?? 0);
			if (count > 0 && active) {
				if (!fits(count, dimensions ?? active.dimensions)) {
					skipped.push({ path: shown, reason: 'limit' });
					continue;
				}
				vectorValues += count * active.dimensions;
				dimensions ??= active.dimensions;
				reusedChunks += count;
				reused.push({ sourceId, sourceFingerprint });
				stamps.push({ sourceId, size, modified, stamp, fingerprint: sourceFingerprint });
				if (mirror)
					uploads.push(
						...(vectorStore.getReusableSource(
							selectedIndexName,
							sourceId,
							sourceFingerprint,
							providerId,
							modelId
						) ?? [])
					);
				indexedFiles += 1;
				continue;
			}
			if (!segments) continue;
			if (!fits(chunks.length)) {
				skipped.push({ path: shown, reason: 'limit' });
				continue;
			}
			stamps.push({ sourceId, size, modified, stamp, fingerprint: sourceFingerprint });
			indexedFiles += 1;
			for (const [chunkIndex, chunk] of chunks.entries())
				pending.push({
					id: `${sourceId}#${chunkIndex}`,
					sourceId,
					sourceFingerprint,
					path: shown,
					chunkIndex,
					lineStart: chunk.lineStart,
					lineEnd: chunk.lineEnd,
					text: chunk.text,
					checksum: createHash('sha256').update(chunk.text).digest('hex'),
					indexedAt: new Date().toISOString(),
				});
			while (pending.length >= BATCH_SIZE) await send(pending.splice(0, BATCH_SIZE));
		}
		if (pending.length > 0) await send(pending.splice(0));
		await Promise.all(sending.splice(0));

		if (!dimensions || records.length + reusedChunks === 0) {
			signal.throwIfAborted();
			assertRagCurrent(configuration);
			assertRagConsent(getRagConfiguration(), providerId, modelId, selectedIndexName, true);
			// First, as only the local index and the manifest say where the copy is: a run that cannot delete it leaves them for the next.
			if (mirror && active) await mirror.discard(selectedIndexName, active.generation, AbortSignal.timeout(15_000));
			vectorStore.purge(selectedIndexName);
			purgeRagManifest(selectedIndexName);
			dropRenamedIndexes(vectorStore, selectedIndexName);
			return result(0);
		}
		signal.throwIfAborted();

		assertRagConsent(configuration, providerId, modelId, selectedIndexName, true);
		assertRagCurrent(configuration);
		assertRagConsent(getRagConfiguration(), providerId, modelId, selectedIndexName, true);
		const mirrorRecipient = mirror
			? ragRecipient('mirror', providerId, modelId, selectedIndexName, configuration)
			: undefined;
		const manifest = dependencies.scheduled ? previous : undefined;
		if (
			active &&
			manifest?.activeNamespace === active.generation &&
			manifest.embeddingRecipient === embeddingRecipient &&
			(!mirror || manifest.mirrorRecipient === mirrorRecipient) &&
			JSON.stringify(manifest.folders) === JSON.stringify(sources) &&
			records.length === 0 &&
			vectorStore.summary(selectedIndexName).chunks === reusedChunks &&
			stamps.every(({ sourceId, size, modified }) => {
				const stored = vectorStore.source(selectedIndexName, sourceId);
				return stored?.size === size && stored.modified === modified;
			})
		) {
			const completedAt = new Date().toISOString();
			vectorStore.touch(selectedIndexName, completedAt);
			writeRagManifest({ ...manifest, completedAt });
			dropRenamedIndexes(vectorStore, selectedIndexName);
			return result(reusedChunks);
		}
		if (mirror) {
			uploadStarted = true;
			await mirror.upload(
				selectedIndexName,
				generation,
				dimensions,
				[...records, ...uploads],
				signal
			);
		}
		signal.throwIfAborted();
		assertRagConsent(configuration, providerId, modelId, selectedIndexName, true);
		assertRagCurrent(configuration);
		assertRagConsent(getRagConfiguration(), providerId, modelId, selectedIndexName, true);

		const completedAt = new Date().toISOString();
		vectorStore.publish({
			indexName: selectedIndexName,
			generation,
			providerId,
			modelId,
			dimensions,
			completedAt,
			records,
			reused,
			sources: stamps,
		});
		published = true;
		writeRagManifest({
			indexName: selectedIndexName,
			activeNamespace: generation,
			providerId,
			modelId,
			dimensions,
			completedAt,
			embeddingRecipient,
			seed,
			mirrorRecipient,
			folders: [...sources],
		});
		if (mirror && active && active.generation !== generation)
			await mirror
				.discard(selectedIndexName, active.generation, AbortSignal.timeout(15_000))
				.catch((error: unknown) =>
					console.warn('RAG', `Could not delete the previous mirrored namespace ${active.generation}`, error)
				);
		dropRenamedIndexes(vectorStore, selectedIndexName);
		return result(records.length + reusedChunks);
	} catch (error) {
		if (mirror && uploadStarted && !published) {
			try {
				await mirror.discard(selectedIndexName, generation, AbortSignal.timeout(15_000));
			} catch (cleanupError) {
				throw new AggregateError(
					[error, cleanupError],
					phrase('knowledgeCleanup', { generation }),
					{ cause: cleanupError }
				);
			}
		}
		throw error;
	} finally {
		if (!dependencies.vectors) vectorStore.close();
	}
}
