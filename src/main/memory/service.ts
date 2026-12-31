import type {
	MemoryConfig,
	MemoryEntry,
	MemoryMessage,
	MemoryRoute,
	MemoryService,
	MemoryStatus,
} from '../../shared/memory_types';
import { MEMORY_FACT_MAX_LENGTH } from '../../shared/memory_types';
import type {
	MemoryChanges,
	MemoryDependencies,
	MemoryState,
	SourceMessage,
	SourceSession,
} from './types';
import { parseMemories } from './parse';
import { recall } from './recall';
import { fingerprint } from './fingerprint';
import { snapshotMarkdown } from './snapshot';
import { snapshotSource } from './snapshot_source';
import { generateMemory } from './generate';
import { stampMemories } from './stamp';
import { appendMemory } from './append';
import { applyChanges } from './apply';
import { privateContent } from './private';
import { baseline } from './baseline';
import { conflictingMemories } from './conflicts';
import { expiredMemories } from './expire';
import { withReplaced } from './replaced';
import { retireMemories } from './retire';
import { tidyMemory } from './tidy';
import { LOGGED } from './unlogged';
import { phrase } from '../phrase';

const IDLE_MS = 120_000;
const TIDY_MS = 24 * 60 * 60_000;
const TIDY_RECORDS = 10;

export class Memory implements MemoryService {
	private state: MemoryState;
	private active?: Promise<MemoryStatus>;
	private controller?: AbortController;
	private timers = new Map<string, NodeJS.Timeout>();
	private changedSessions = new Set<string>();
	private caughtUp = false;
	private drain?: Promise<void>;
	private queue: Promise<unknown> = Promise.resolve();
	private revision = 0;
	private started = false;
	private stopped = false;
	private error: string | null = null;
	private pending = 0;

	constructor(private readonly dependencies: MemoryDependencies) {
		const state = structuredClone(dependencies.store.load());
		this.state = {
			...state,
			config: {
				enabled: state.config.enabled,
				includeInPrompt: state.config.includeInPrompt ?? true,
				providerId: state.config.providerId,
				modelId: state.config.modelId,
				modelOptions: state.config.modelOptions,
				memoryType: state.config.memoryType,
			},
		};
		if (
			'scheduleEnabled' in state.config ||
			'cronExpression' in state.config ||
			'timezone' in state.config
		)
			dependencies.store.save(structuredClone(this.state));
	}

	// The switches, the model and the type in use: its own, or those of the memory it follows.
	private get config(): MemoryConfig {
		return this.dependencies.config?.() ?? this.state.config;
	}
	getConfig(): MemoryConfig {
		return structuredClone(this.config);
	}
	status(): MemoryStatus {
		return {
			running: Boolean(this.active),
			lastSuccess: this.state.lastSuccess,
			error: this.error,
			pending: this.pending,
		};
	}
	read(): Promise<string> {
		return this.dependencies.read();
	}
	async list(): Promise<MemoryEntry[]> {
		const entries = parseMemories(await this.read());
		const conflicts = conflictingMemories(entries);
		return [
			...new Map(
				entries.map(({ lineIndex: _line, reason, ...entry }) => {
					const replacement = reason?.startsWith('superseded:')
						? entries.find((item) => item.id === reason.slice(11))
						: undefined;
					return [
						entry.id,
						{
							...entry,
							...(entry.retiredAt
								? {
										reason: reason === 'expired' ? 'expired' : 'superseded',
										...(replacement ? { replacedBy: replacement.fact } : {}),
									}
								: {}),
							...(conflicts.has(entry.id) ? { conflict: conflicts.get(entry.id) } : {}),
						} as MemoryEntry,
					];
				})
			).values(),
		];
	}
	async context(query: string): Promise<string> {
		if (!this.config.includeInPrompt) return '';
		return recall(await this.read(), query);
	}
	async search(query: string): Promise<string> {
		if (!this.config.includeInPrompt) throw new Error('The user has switched off memory in chats.');
		return recall(await this.read(), query, true);
	}
	async capture(
		sessionId: string,
		messages: readonly MemoryMessage[],
		route?: MemoryRoute,
		now = false
	): Promise<void> {
		const id = sessionId.toLowerCase();
		const markdown = snapshotMarkdown(id, messages, new Date(), route);
		const withheld = await this.lock(async () => {
			await this.dependencies.writeSession(id, markdown);
			// A memory that follows another's switches is not told when they change, so what is said while memory is off is set
			// aside as it comes, as configure does for its own: it is not taken up once memory is on again.
			if ((this.config.enabled || !this.dependencies.config) && !this.withheld(route)) return false;
			const [source] = await this.dependencies.sources(id);
			this.withhold([{ id, messages: source?.messages ?? [] }]);
			return true;
		});
		if (!withheld) this.schedule(id, now ? 0 : IDLE_MS);
	}
	async remove(sessionId: string): Promise<void> {
		const id = sessionId.toLowerCase();
		clearTimeout(this.timers.get(id));
		this.timers.delete(id);
		await this.lock(async () => {
			await this.dependencies.removeSession(id);
			const { [id]: _removed, ...checkpoints } = this.state.checkpoints;
			const { [id]: _hidden, ...withheld } = this.state.withheld ?? {};
			this.persist({ ...this.state, checkpoints, withheld });
		});
		for (const entry of await this.list()) if (entry.source === id && entry.fact.startsWith(LOGGED)) await this.forget(entry.id);
	}
	async disregard(chats: readonly { id: string; messages: readonly MemoryMessage[] }[]): Promise<void> {
		const sources = chats.map(({ id, messages }) =>
			snapshotSource(id.toLowerCase(), snapshotMarkdown(id.toLowerCase(), messages))
		);
		await this.lock(async () => this.withhold(sources));
	}

	async configure(patch: Partial<MemoryConfig>): Promise<MemoryConfig> {
		return this.lock(async () => {
			const config = { ...this.getConfig(), ...patch };
			if (
				(patch.providerId !== undefined && patch.providerId !== this.state.config.providerId) ||
				(patch.modelId !== undefined && patch.modelId !== this.state.config.modelId)
			) {
				config.modelOptions = patch.modelOptions ?? {};
			}
			this.dependencies.validate(config);
			const sources =
				config.enabled && !this.state.config.enabled ? await this.dependencies.sources() : [];
			this.invalidate();
			const state = { ...this.state, config };
			for (const { id, messages } of sources) {
				const seen = new Set(state.checkpoints[id]);
				const fingerprints = messages.map((message) => message.fingerprint);
				const held = fingerprints.filter((value) => !seen.has(value));
				if (!held.length) continue;
				state.withheld = {
					...state.withheld,
					[id]: [...(state.withheld?.[id] ?? []), ...held],
				};
				state.checkpoints = { ...state.checkpoints, [id]: fingerprints };
			}
			this.persist(state);
			return this.getConfig();
		});
	}

	async start(): Promise<void> {
		this.stopped = false;
		this.started = true;
		await this.dependencies.sweep?.().catch(() => undefined);
		await this.initialize().catch((error: unknown) => {
			this.error = error instanceof Error ? error.message : phrase('memoryNotStarted');
		});
		await this.expire().catch(() => undefined);
		this.caughtUp = false;
	}
	async stop(): Promise<void> {
		this.stopped = true;
		this.started = false;
		for (const timer of this.timers.values()) clearTimeout(timer);
		this.timers.clear();
		this.changedSessions.clear();
		this.invalidate();
		await this.active;
		await this.drain;
		await this.queue;
	}
	refresh(trigger: 'manual' | 'startup' | 'wake' = 'manual'): Promise<MemoryStatus> {
		if (this.active) return this.active;
		if (this.stopped || (trigger !== 'manual' && !this.config.enabled))
			return Promise.resolve(this.status());
		return this.run(trigger);
	}

	async edit(markdown: string, expected?: string): Promise<void> {
		if (typeof markdown !== 'string' || markdown.length > 2_000_000)
			throw new Error('Invalid memory document.');
		this.invalidate();
		await this.lock(async () => {
			const current = await this.read();
			if (expected !== undefined && current !== expected)
				throw new Error(phrase('memoryEdited'));
			const previous = parseMemories(current);
			const kept = new Set(parseMemories(markdown).map((entry) => entry.id));
			await this.replace(
				stampMemories(markdown, current),
				previous.filter((entry) => !kept.has(entry.id)).map((entry) => entry.id)
			);
		});
	}
	async remember(fact: string, source?: string): Promise<MemoryEntry> {
		const text = fact.trim().replace(/\s+/gu, ' ');
		if (!text || text.length > MEMORY_FACT_MAX_LENGTH) throw new Error(phrase('memoryFact'));
		if (privateContent(text))
			throw new Error(phrase('memorySensitive'));
		this.invalidate();
		return this.lock(async () => {
			const markdown = await this.read();
			const id = parseMemories(`- ${text}`)[0].id;
			const existing = parseMemories(markdown).find((entry) => entry.id === id);
			const base = existing?.retiredAt
				? markdown
						.split('\n')
						.filter((_line, index) => index !== existing.lineIndex)
						.join('\n')
				: markdown;
			const next =
				existing && !existing.retiredAt
					? markdown
					: stampMemories(appendMemory(base, text, 'Remembered'), markdown, undefined, source);
			if (!existing || existing.retiredAt) await this.replace(next, []);
			const {
				lineIndex: _line,
				retiredAt: _retired,
				reason: _reason,
				...entry
			} = parseMemories(next).find((item) => item.id === id)!;
			return entry;
		});
	}
	async update(id: string, fact: string): Promise<void> {
		const text = fact.trim().replace(/\s+/gu, ' ');
		if (!text || text.length > MEMORY_FACT_MAX_LENGTH) throw new Error(phrase('memoryFact'));
		if (privateContent(text))
			throw new Error(phrase('memorySensitive'));
		this.invalidate();
		await this.lock(async () => {
			const markdown = await this.read();
			const entries = parseMemories(markdown);
			const entry = entries.find((item) => item.id === id);
			if (!entry) throw new Error(phrase('memoryEdited'));
			const lines = markdown.split('\n');
			const next = parseMemories(`- ${text}`)[0].id;
			const other = next === id ? undefined : entries.find((item) => item.id === next);
			const returns = Boolean(other?.retiredAt && !entry.retiredAt);
			if (!other || returns)
				lines[entry.lineIndex] = lines[entry.lineIndex].replace(
					/^(\s*[-*]\s+)(?:\[memory-[a-f0-9]{16}\] )?.+?((?: <!-- kucedr:[^>]* -->)*)$/i,
					(_line, bullet: string, markers: string) => `${bullet}${text}${markers}`
				);
			if (other) lines.splice((returns ? other : entry).lineIndex, 1);
			// What the record replaced stays tied to it, so it goes with it when it is deleted.
			const edited = lines.join('\n').replaceAll(`superseded:${id} `, `superseded:${next} `);
			await this.replace(stampMemories(edited, markdown), [id]);
		});
	}
	async forget(match: string): Promise<{ removed: number; facts: string[] }> {
		const query = match.trim().toLowerCase();
		if (!query) throw new Error('A memory ID or text match is required.');
		this.invalidate();
		const words = new RegExp(
			`(?<![\\p{L}\\p{N}])${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`,
			'iu'
		);
		return this.lock(async () => {
			const markdown = await this.read();
			const all = parseMemories(markdown);
			const entries = all.filter((entry) =>
				/^memory-[a-f0-9]{16}$/.test(query) ? entry.id === query : words.test(entry.fact)
			);
			if (!entries.length) return { removed: 0, facts: [] };
			const gone = withReplaced(all, entries);
			const lines = new Set(gone.map((entry) => entry.lineIndex));
			await this.replace(
				markdown
					.split('\n')
					.filter((_line, index) => !lines.has(index))
					.join('\n'),
				entries.map((entry) => entry.id),
				false,
				gone.map((entry) => entry.id)
			);
			return { removed: entries.length, facts: [...new Set(entries.map((entry) => entry.fact))] };
		});
	}
	async clear(): Promise<void> {
		this.invalidate();
		await this.lock(async () =>
			this.replace(
				'',
				parseMemories(await this.read()).map((entry) => entry.id),
				true
			)
		);
	}

	private async expire(): Promise<void> {
		await this.lock(async () => {
			const markdown = await this.read();
			const ids = expiredMemories(markdown);
			if (ids.length)
				await this.replace(retireMemories(markdown, new Map(ids.map((id) => [id, 'expired']))), []);
		});
	}
	private async replace(markdown: string, suppressed: string[], reset = false, deleted = suppressed): Promise<void> {
		const present = new Set(parseMemories(markdown).map((entry) => entry.id));
		const state = {
			...this.state,
			...(reset
				? { initialized: true, checkpoints: baseline(await this.dependencies.sources()) }
				: {}),
			suppressed: [...new Set([...this.state.suppressed, ...suppressed])].filter(
				(id) => !present.has(id)
			),
		};
		this.persist({
			...this.state,
			mutation: {
				digest: fingerprint(markdown),
				checkpoints: state.checkpoints,
				suppressed: state.suppressed,
			},
		});
		try {
			await this.dependencies.write(markdown);
		} catch (error) {
			const { mutation: _mutation, ...previous } = this.state;
			this.persist(previous);
			throw error;
		}
		const { mutation: _mutation, ...committed } = state;
		this.persist(committed);
		if (reset) {
			this.pending = 0;
			await this.dependencies.writeCopy('');
		} else await this.dropFromCopy(deleted);
	}
	private invalidate(): void {
		this.revision += 1;
		this.controller?.abort();
	}
	private persist(state: MemoryState): void {
		this.dependencies.store.save(structuredClone(state));
		this.state = state;
	}
	private lock<T>(operation: () => Promise<T>): Promise<T> {
		const result = this.queue.then(operation);
		this.queue = result.catch(() => undefined);
		return result;
	}
	private run(
		trigger: 'manual' | 'startup' | 'wake' | 'capture',
		sessionId?: string
	): Promise<MemoryStatus> {
		return this.track((signal) => this.process(signal, trigger, sessionId), 5);
	}
	private track(work: (signal: AbortSignal) => Promise<void>, minutes: number): Promise<MemoryStatus> {
		const controller = new AbortController();
		const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(minutes * 60_000)]);
		this.controller = controller;
		this.error = null;
		this.active = work(signal)
			.catch((error: unknown) => {
				if (!controller.signal.aborted)
					this.error = error instanceof Error ? error.message : phrase('memoryNotRefreshed');
			})
			.then(() => {
				this.active = undefined;
				this.controller = undefined;
				return this.status();
			});
		return this.active;
	}
	private withheld(route?: MemoryRoute): boolean {
		const { providerId, modelId } = this.config;
		return Boolean(
			providerId &&
			modelId &&
			!this.dependencies.local(providerId) &&
			(!route || this.dependencies.local(route.providerId))
		);
	}
	private withhold(sources: Pick<SourceSession, 'id' | 'messages'>[]): void {
		const fingerprints = Object.fromEntries(
			sources.map((source) => [source.id, source.messages.map((message) => message.fingerprint)])
		);
		this.persist({
			...this.state,
			checkpoints: { ...this.state.checkpoints, ...fingerprints },
			withheld: { ...this.state.withheld, ...fingerprints },
		});
	}
	private schedule(sessionId: string, delay: number): void {
		if (!this.started || !this.config.enabled) return;
		clearTimeout(this.timers.get(sessionId));
		const timer = setTimeout(() => {
			this.timers.delete(sessionId);
			this.enqueueSession(sessionId);
		}, delay);
		timer.unref();
		this.timers.set(sessionId, timer);
	}
	private enqueueSession(sessionId: string): void {
		if (!this.started || !this.config.enabled) return;
		this.changedSessions.add(sessionId);
		if (this.drain) return;
		this.drain = this.drainSessions().finally(() => {
			this.drain = undefined;
			const [next] = this.changedSessions;
			if (next) this.enqueueSession(next);
		});
	}
	private async drainSessions(): Promise<void> {
		while (this.started && this.config.enabled && this.changedSessions.size) {
			while (this.active) await this.active;
			if (!this.started || !this.config.enabled) return;
			const [sessionId] = this.changedSessions;
			this.changedSessions.delete(sessionId);
			// The first turn after start also catches up on what earlier runs left pending.
			const revision = this.revision;
			await (this.caughtUp ? this.run('capture', sessionId) : this.run('startup'));
			if (revision !== this.revision) {
				if (this.started) this.changedSessions.add(sessionId);
				continue;
			}
			this.caughtUp = true;
			if (!this.error && (await this.untidy().catch(() => false)) && this.started)
				await this.track((signal) => this.tidy(signal, sessionId), 15);
		}
	}
	private async untidy(): Promise<boolean> {
		const last = this.state.lastTidy;
		if (last && Date.now() - Date.parse(last) < TIDY_MS) return false;
		const added = parseMemories(await this.read()).filter(
			(entry) => !entry.retiredAt && (entry.createdAt ?? '') > (last ?? '')
		);
		return added.length >= TIDY_RECORDS;
	}
	private async tidy(signal: AbortSignal, sessionId: string): Promise<void> {
		const config = this.getConfig();
		const [source] = await this.dependencies.sources(sessionId);
		const model =
			config.providerId && config.modelId
				? config
				: source?.route && { ...config, ...source.route, modelOptions: {} };
		if (!model) return;
		const revision = this.revision;
		const markdown = await this.read();
		// Set first, so a tidy-up that fails waits a day too instead of costing a call after every chat.
		await this.lock(async () => this.persist({ ...this.state, lastTidy: new Date().toISOString() }));
		const next = await tidyMemory(this.dependencies, model, markdown, this.state.suppressed, signal, sessionId);
		await this.lock(async () => {
			signal.throwIfAborted();
			if (next === markdown || revision !== this.revision || markdown !== (await this.read())) return;
			await this.dependencies.writeCopy(markdown);
			await this.dependencies.write(next);
		});
	}
	// What the user or the model deletes is deleted from the copy too.
	private async dropFromCopy(ids: readonly string[]): Promise<void> {
		const copy = ids.length ? await this.dependencies.readCopy() : '';
		if (!copy) return;
		const lines = new Set(
			parseMemories(copy)
				.filter((entry) => ids.includes(entry.id))
				.map((entry) => entry.lineIndex)
		);
		if (lines.size)
			await this.dependencies.writeCopy(
				copy
					.split('\n')
					.filter((_line, index) => !lines.has(index))
					.join('\n')
			);
	}
	private async initialize(): Promise<void> {
		await this.dependencies.prepare?.();
		await this.lock(async () => {
			let state = this.state;
			if (state.mutation) {
				const { mutation, ...previous } = state;
				state =
					fingerprint(await this.read()) === mutation.digest
						? {
								...previous,
								initialized: true,
								checkpoints: mutation.checkpoints,
								suppressed: mutation.suppressed,
							}
						: previous;
				this.persist(state);
			}
			if (!state.initialized) {
				state = {
					...state,
					initialized: true,
					checkpoints: baseline(await this.dependencies.sources()),
				};
				this.persist(state);
			}
		});
	}
	private async process(
		signal: AbortSignal,
		trigger: 'manual' | 'startup' | 'wake' | 'capture',
		sessionId?: string
	): Promise<void> {
		const wasInitialized = this.state.initialized;
		await this.initialize();
		await this.expire();
		signal.throwIfAborted();
		const config = this.getConfig();
		const explicit = Boolean(config.providerId && config.modelId);
		if (explicit) this.dependencies.validate(config);
		if (trigger === 'manual' && wasInitialized && !(await this.dependencies.exists())) {
			await this.lock(async () => this.persist({ ...this.state, checkpoints: {} }));
		}
		const sources = await this.dependencies.sources(sessionId);
		const withheld = sources.filter((source) => this.withheld(source.route));
		if (withheld.length) await this.lock(async () => this.withhold(withheld));
		const queues = sources
			.filter((source) => !withheld.includes(source) && (explicit || source.route))
			.map((source) => {
				const processed = new Set([
					...(this.state.checkpoints[source.id] ?? []),
					...(this.state.withheld?.[source.id] ?? []),
				]);
				return {
					source,
					config: explicit ? config : { ...config, ...source.route, modelOptions: {} },
					pending: source.messages.filter((message) => !processed.has(message.fingerprint)),
				};
			});
		this.pending = queues.reduce((total, { pending }) => total + pending.length, 0);
		const calls = new Map<string, number>();
		let failure: unknown;
		for (const { source, config: model, pending: unprocessed } of queues) {
			const route = `${model.providerId} ${model.modelId}`;
			let pending = unprocessed;
			while (pending.length && (calls.get(route) ?? 0) < 20) {
				signal.throwIfAborted();
				const batch: SourceMessage[] = [];
				let size = 0;
				for (const message of pending) {
					if (batch.length && (size + message.text.length > 12_000 || batch.length >= 24)) break;
					batch.push(message);
					size += message.text.length;
				}
				const hidden = new Set(this.state.withheld?.[source.id]);
				const context = source.messages
					.slice(0, source.messages.indexOf(batch[0]))
					.filter((message) => message.role === 'user' && !hidden.has(message.fingerprint))
					.slice(-1);
				const revision = this.revision;
				const markdown = await this.read();
				calls.set(route, (calls.get(route) ?? 0) + 1);
				let changes: MemoryChanges | undefined;
				try {
					changes = await generateMemory(
						this.dependencies,
						model,
						batch,
						markdown,
						signal,
						context,
						source.id,
						source.updatedAt ? new Date(source.updatedAt) : undefined
					);
				} catch (error) {
					signal.throwIfAborted();
					failure ??= error;
					break;
				}
				const committed = await this.lock(async () => {
					signal.throwIfAborted();
					if (revision !== this.revision || markdown !== (await this.read())) return false;
					const [current] = await this.dependencies.sources(source.id);
					if (!current) return false;
					let suppressed = this.state.suppressed;
					const live = new Set(current.messages.map((message) => message.fingerprint));
					if (![...context, ...batch].every((message) => live.has(message.fingerprint)))
						return false;
					if (changes !== undefined) {
						const next = applyChanges(markdown, changes, this.state.suppressed);
						if (next.markdown !== markdown)
							await this.dependencies.write(
								stampMemories(next.markdown, markdown, undefined, source.id)
							);
						suppressed = [...new Set([...this.state.suppressed, ...next.suppressed])];
						await this.dropFromCopy(next.deleted);
					}
					const processed = new Set([
						...(this.state.checkpoints[source.id] ?? []),
						...batch.map((message) => message.fingerprint),
					]);
					this.persist({
						...this.state,
						suppressed,
						checkpoints: {
							...this.state.checkpoints,
							[source.id]: current.messages
								.map((message) => message.fingerprint)
								.filter((value) => processed.has(value)),
						},
					});
					this.pending -= batch.length;
					return true;
				});
				if (!committed) break;
				pending = pending.slice(batch.length);
			}
		}
		if (failure) throw failure;
		await this.lock(async () => {
			signal.throwIfAborted();
			this.persist({ ...this.state, lastSuccess: new Date().toISOString() });
		});
	}
}
