import type { EmbeddingResult } from '../../../../shared/embedding_types';

export interface EmbeddingInput {
	texts: string[];
	inputType: 'document' | 'query';
	providerId: string;
	modelId: string;
}

export interface EmbeddingProvider {
	embed(input: EmbeddingInput, signal?: AbortSignal): Promise<EmbeddingResult>;
	concurrency?(providerId: string, modelId: string): number | undefined;
}

export interface RagArtifactRecord {
	id: string;
	values: number[];
	metadata: { path: string; text: string };
}

export interface RagArtifact {
	indexName: string;
	activeNamespace: string;
	providerId: string;
	modelId: string;
	dimensions: number;
	records: RagArtifactRecord[];
}

export interface RagChunkSpan {
	text: string;
	lineStart: number;
	lineEnd: number;
}

export interface RagIndexDependencies {
	embeddings?: EmbeddingProvider;
	vectors?: VectorStore;
	mirror?: RagMirror;
	signal?: AbortSignal;
	scheduled?: boolean;
	progress?: (done: number, total: number) => void;
}

export type { RagIndexResult } from '../../../../shared/rag_status';

export interface RagManifest {
	indexName: string;
	activeNamespace: string;
	artifactFile?: string;
	providerId: string;
	modelId: string;
	dimensions: number;
	completedAt: string;
	embeddingRecipient?: string;
	seed?: string;
	mirrorRecipient?: string;
	folders?: string[];
}

export interface RagMatch {
	sourceId: string;
	chunkId: string;
	path: string;
	lineStart: number;
	lineEnd: number;
	checksum: string;
	indexedAt: string;
	text: string;
	score: number;
}

export interface RagScheduleLogger {
	info(source: string, message: string, data?: unknown): void;
	error(source: string, message: string, data?: unknown): void;
}

export interface RagSearchDependencies {
	embeddings?: EmbeddingProvider;
	vectors?: VectorStore;
	signal?: AbortSignal;
}

export interface RagSegment {
	readonly label?: string;
	readonly text: string;
}

export interface RagSource {
	readonly source: string;
	readonly sourceIndex: number;
	readonly file: string;
	readonly size: number;
	readonly modified: number;
	readonly segments?: readonly RagSegment[];
}

export interface VectorIndex {
	indexName: string;
	generation: string;
	providerId: string;
	modelId: string;
	dimensions: number;
	completedAt: string;
}

export interface VectorRecord {
	id: string;
	sourceId: string;
	sourceFingerprint: string;
	path: string;
	chunkIndex: number;
	lineStart: number;
	lineEnd: number;
	text: string;
	checksum: string;
	indexedAt: string;
	vector: number[];
}

export type VectorChunk = Omit<VectorRecord, 'vector'>;

export interface VectorHit {
	id: string;
	score: number;
}

export interface VectorReuse {
	sourceId: string;
	sourceFingerprint: string;
}

export interface VectorSource {
	sourceId: string;
	size: number;
	modified: number;
	stamp: string;
	fingerprint: string;
}

export interface VectorPublication extends VectorIndex {
	records: readonly VectorRecord[];
	reused?: readonly VectorReuse[];
	sources?: readonly VectorSource[];
}

export interface VectorStore {
	getIndex(indexName: string): VectorIndex | undefined;
	getReusableSource(
		indexName: string,
		sourceId: string,
		sourceFingerprint: string,
		providerId: string,
		modelId: string
	): VectorRecord[] | undefined;
	reusable(
		indexName: string,
		sourceId: string,
		sourceFingerprint: string,
		providerId: string,
		modelId: string
	): number;
	source(indexName: string, sourceId: string): VectorSource | undefined;
	publish(publication: VectorPublication): void;
	touch(indexName: string, completedAt: string): void;
	search(indexName: string, vector: readonly number[], topK: number): VectorHit[];
	keyword(indexName: string, query: string, topK: number): string[];
	chunks(indexName: string, ids: readonly string[]): VectorChunk[];
	around(indexName: string, id: string, span: number): VectorChunk[];
	summary(indexName: string): {
		chunks: number;
		paths: string[];
		byPath: Array<{ path: string; chunks: number }>;
	};
	files(indexName: string): Array<{ sourceId: string; path: string; chunks: number }>;
	exportIndex(indexName: string, generation?: string): VectorPublication | undefined;
	purge(indexName: string, generation?: string): { records: number; indexRemoved: boolean };
	close(): void;
}

export interface IndexRow {
	index_name: string;
	active_generation: string;
	provider_id: string;
	model_id: string;
	dimensions: number;
	completed_at: string;
}

export interface RecordRow {
	id: string;
	source_id: string;
	source_fingerprint: string;
	path: string;
	chunk_index: number;
	line_start: number;
	line_end: number;
	text: string;
	checksum: string;
	indexed_at: string;
	vector: Uint8Array;
}

export interface RagMirror {
	upload(
		indexName: string,
		generation: string,
		dimensions: number,
		records: readonly VectorRecord[],
		signal?: AbortSignal
	): Promise<void>;
	discard(indexName: string, generation: string, signal?: AbortSignal): Promise<void>;
}
