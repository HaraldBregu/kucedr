export const MEMORY_FACT_MAX_LENGTH = 2000;

export interface MemoryConfig {
	enabled: boolean;
	includeInPrompt: boolean;
	providerId: string;
	modelId: string;
	modelOptions: Record<string, unknown>;
	memoryType: 'facts' | 'summaries' | 'both';
}
export interface MemoryEntry {
	id: string;
	fact: string;
	section?: string;
	source?: string;
	createdAt?: string;
	retiredAt?: string;
	reason?: 'expired' | 'superseded';
	replacedBy?: string;
	conflict?: string;
}
export interface MemoryStatus {
	running: boolean;
	lastSuccess: string | null;
	error: string | null;
	pending: number;
}
export interface MemoryMessage {
	role: string;
	content: unknown;
}
export interface MemoryRoute {
	providerId: string;
	modelId: string;
}
export interface MemoryService {
	getConfig(): MemoryConfig;
	configure(patch: Partial<MemoryConfig>): Promise<MemoryConfig>;
	refresh(trigger?: 'manual' | 'startup' | 'wake'): Promise<MemoryStatus>;
	status(): MemoryStatus;
	context(query: string): Promise<string>;
	// The saved records that match, each with the day it was saved.
	search(query: string): Promise<string>;
	list(): Promise<MemoryEntry[]>;
	read(): Promise<string>;
	edit(markdown: string, expected?: string): Promise<void>;
	remember(fact: string, source?: string): Promise<MemoryEntry>;
	update(id: string, fact: string): Promise<void>;
	forget(match: string): Promise<{ removed: number; facts: string[] }>;
	clear(): Promise<void>;
	// now: extract right away instead of after the chat has been idle for a while.
	capture(sessionId: string, messages: readonly MemoryMessage[], route?: MemoryRoute, now?: boolean): Promise<void>;
	remove(sessionId: string): Promise<void>;
	disregard(chats: readonly { id: string; messages: readonly MemoryMessage[] }[]): Promise<void>;
	start(): Promise<void>;
	stop(): Promise<void>;
}
export interface MemoryApi {
	getConfig(): Promise<MemoryConfig>;
	configure(patch: Partial<MemoryConfig>): Promise<MemoryConfig>;
	refresh(): Promise<MemoryStatus>;
	status(): Promise<MemoryStatus>;
	list(): Promise<MemoryEntry[]>;
	read(): Promise<string>;
	edit(markdown: string, expected?: string): Promise<void>;
	update(id: string, fact: string): Promise<void>;
	forget(match: string): Promise<{ removed: number; facts: string[] }>;
	clear(): Promise<void>;
}
