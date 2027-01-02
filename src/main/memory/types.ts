import type { MemoryConfig, MemoryRoute } from '../../shared/memory_types';

export interface SourceMessage {
	fingerprint: string;
	role: 'user' | 'assistant';
	text: string;
}
export interface SourceSession {
	id: string;
	updatedAt?: string;
	route?: MemoryRoute;
	messages: SourceMessage[];
}
export interface MemoryChanges {
	add: { section: string; text: string }[];
	remove: string[];
}
export interface MemoryState {
	config: MemoryConfig;
	initialized: boolean;
	checkpoints: Record<string, string[]>;
	withheld?: Record<string, string[]>;
	suppressed: string[];
	lastSuccess: string | null;
	lastTidy?: string;
	mutation?: { digest: string; checkpoints: Record<string, string[]>; suppressed: string[] };
}
export interface MemoryDependencies {
	store: { load(): MemoryState; save(state: MemoryState): void };
	// The switches, the model and the type of the memory this one follows, in place of its own.
	config?(): MemoryConfig;
	prepare?(): Promise<void>;
	sweep?(): Promise<void>;
	sources(sessionId?: string): Promise<SourceSession[]>;
	exists(): Promise<boolean>;
	read(): Promise<string>;
	write(markdown: string): Promise<void>;
	// The copy kept from before the last tidy-up; an empty one is deleted.
	readCopy(): Promise<string>;
	writeCopy(markdown: string): Promise<void>;
	writeSession(sessionId: string, markdown: string): Promise<void>;
	removeSession(sessionId: string): Promise<void>;
	infer(
		config: MemoryConfig,
		systemPrompt: string,
		request: string,
		signal: AbortSignal,
		sessionId?: string
	): Promise<string>;
	local(providerId: string): boolean;
	validate(config: MemoryConfig): void;
}
export interface StoredEntry {
	id: string;
	fact: string;
	lineIndex: number;
	section?: string;
	source?: string;
	createdAt?: string;
	retiredAt?: string;
	reason?: string;
}
