import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import path from 'node:path';
import { existsSync, realpathSync, renameSync } from 'node:fs';
import type {
	CodingActivity,
	CodingActivityApproval,
	CodingActivityStatus,
	CodingResponseEvent,
	CodingRunRequest,
	CodingSettings,
	CodingThinkingLevel,
	CodingUsage,
} from '../../shared/coding_types';
import { writeFileAtomic } from '../browser/write';
import { readSealed } from '../vault/read';
import { seal } from '../vault/seal';
import type { Coder } from './coding';
import { codingSessionsLocation } from './location';
import { repository } from './repository';
import { samePathOrWithin } from '../agent/permissions/same_path_or_within';

const OWNER = -1;
const MAX_TEXT = 12_000;
const MAX_EVENTS = 50;
export const MAX_WAIT_MS = 510_000;
const MAX_REVIEW_MINUTES = 30;
const MAX_STOP_MS = 5000;

export interface CodingSessionSummary {
	readonly session: string;
	readonly status: CodingActivityStatus;
	readonly harness: string;
	readonly model?: string;
	readonly effort?: CodingThinkingLevel;
	readonly folder: string;
	readonly task: string;
	readonly waitsFor?: string;
	readonly lastEventAt?: string;
	readonly text: string;
	readonly events: readonly string[];
	readonly changedFiles: readonly string[];
	readonly declined: readonly string[];
	readonly questions: readonly string[];
	readonly usage?: CodingUsage & { readonly billing: 'external' };
	readonly error?: string;
}

interface Live {
	id: string;
	chatId: string;
	workspaceId: string;
	harness: string;
	harnessName: string;
	model?: string;
	effort?: CodingThinkingLevel;
	folder: string;
	task: string;
	review?: boolean;
	projectId: string;
	runId: string;
	status: CodingActivityStatus;
	startedAt: string;
	text: string;
	events: string[];
	lastEvent?: string;
	lastEventAt?: string;
	pending?: CodingRunRequest;
	changedFiles: Set<string>;
	declined: string[];
	questions: string[];
	usage?: CodingUsage;
	error?: string;
	turn: Promise<void>;
	attention: Set<() => void>;
	reported: boolean;
	stopped: boolean;
	release?: (turn?: Promise<void>) => void;
}

type Saved = Omit<Live, 'changedFiles' | 'turn' | 'attention' | 'reported' | 'release'> & { changedFiles: string[] };

export interface CodingStart {
	readonly name?: string;
	readonly type?: string;
	readonly folder: string;
	readonly task: string;
	readonly review?: boolean;
	readonly model?: string;
	readonly effort?: CodingThinkingLevel;
	readonly workspaceId?: string;
	// The session's id when the caller picks it; a bot's chat and its coding session share one.
	readonly id?: string;
	// Sent ahead of the task, and left out of the task Activity shows.
	readonly instructions?: string;
}

const MAX_HISTORY = 60;
const clip = (text: string, size: number): string => (text.length > size ? `…${text.slice(-size)}` : text);

// Coding-agent sessions the chat agent starts and manages in the background.
export class CodingSessions {
	private loaded?: Map<string, Live>;
	private readonly approvals = new Map<string, CodingActivityApproval & { runId: string }>();
	private readonly taps = new Map<string, (delta: string) => void>();
	private refreshed = 0;
	onChange?: () => void;
	onApproval?: (approval: CodingActivityApproval) => void;
	onSettled?: (chatId: string, workspaceId: string, report: string) => void;

	constructor(
		private readonly coder: Coder,
		private readonly file = path.join(codingSessionsLocation(), 'activity.json')
	) {}

	// Read on first use, not at startup: the vault key can only be read once the app is ready.
	private get live(): Map<string, Live> {
		if (this.loaded) return this.loaded;
		this.loaded = this.load();
		this.drain();
		return this.loaded;
	}

	// running counts each agent's sessions in every workspace: they share its account.
	agents() {
		const running = [...this.live.values()].filter((entry) => this.active(entry));
		return this.coder.signedInHarnesses().map((harness) => ({
			name: harness.id,
			type: harness.type,
			title: harness.name,
			canSteer: true,
			canReview: true,
			running: running.filter((entry) => entry.harness === harness.id).length,
		}));
	}

	// The models a signed-in agent can run, for start's model field.
	async models(name?: string) {
		const catalog = await this.coder.listModels(this.agent(name).id);
		return catalog.providers.flatMap((provider) => provider.models.map(({ id, name: title }) => ({ id, name: title })));
	}

	available(): boolean {
		return this.coder.signedInHarnesses().length > 0;
	}

	async start(chatId: string, request: CodingStart): Promise<CodingSessionSummary> {
		const folder = this.folder(request.folder);
		const agent = this.agent(request.name, request.type);
		if (request.model && !(await this.models(agent.id)).some((model) => model.id === request.model))
			throw new Error(`${agent.name} has no model ${request.model}. List them with action models.`);
		const saved = this.coder.getSettings(agent.id);
		const settings: CodingSettings = {
			...saved,
			modelId: request.model ?? saved.modelId,
			toolMode: request.review ? 'read-only' : saved.toolMode === 'auto' ? 'auto' : 'coding',
			thinkingLevel: request.effort ?? saved.thinkingLevel,
		};
		const id = request.id ?? randomUUID();
		// The folder is checked after the last wait, so two starts in one folder cannot both get through.
		return this.summary(
			await this.begin(
				{
					id,
					chatId,
					workspaceId: request.workspaceId ?? '',
					harness: settings.runtime,
					harnessName: agent.name,
					...(settings.modelId ? { model: settings.modelId } : {}),
					effort: settings.thinkingLevel,
					folder,
					task: request.task,
					...(request.review ? { review: true } : {}),
					projectId: '',
					runId: '',
					status: 'idle',
					startedAt: new Date().toISOString(),
					text: '',
					events: [],
					changedFiles: new Set(),
					declined: [],
					questions: [],
					turn: Promise.resolve(),
					attention: new Set(),
					reported: false,
					stopped: false,
				},
				{
					projectId: '',
					sessionId: id,
					mode: 'agent',
					input: request.instructions ? `${request.instructions}\n\n${request.task}` : request.task,
					workingDirectory: folder,
					settings,
				}
			)
		);
	}

	// One turn of a bot that runs on a coding agent, in the session that carries its chat's id; returns once the turn has ended.
	// No chat is woken: the caller has the result. The instructions go ahead of the first task only, the note ahead of every task.
	// ponytail: a chat whose bot moved to another agent starts over there without the old agent's context; replay the chat if that is missed.
	async turn(
		request: CodingStart & { id: string; name: string; workspaceId: string; note?: string },
		onText: (delta: string) => void,
		signal: AbortSignal
	): Promise<CodingSessionSummary> {
		const known = this.live.get(request.id);
		if (known && known.harness !== request.name) await this.delete(known.workspaceId, known.id);
		this.taps.set(request.id, onText);
		try {
			const { note, ...start } = request;
			const join = (...parts: (string | undefined)[]): string => parts.filter(Boolean).join('\n\n');
			if (this.live.has(request.id)) await this.send('', request.workspaceId, request.id, join(note, request.task));
			else await this.start('', { ...start, instructions: join(request.instructions, note) });
			const entry = this.owned(request.workspaceId, request.id);
			const stop = (): void => void this.halt(entry);
			signal.addEventListener('abort', stop, { once: true });
			if (signal.aborted) stop();
			await entry.turn.finally(() => signal.removeEventListener('abort', stop));
			return this.summary(entry);
		} finally {
			this.taps.delete(request.id);
		}
	}

	fullAccess(workspaceId: string, request: { name?: string; type?: string; review?: boolean; session?: string }): boolean {
		try {
			const entry = request.session ? this.owned(workspaceId, request.session) : undefined;
			if (request.review || entry?.review) return false;
			return this.coder.getSettings(entry ? entry.harness : this.agent(request.name, request.type).id).toolMode === 'auto';
		} catch {
			return false;
		}
	}

	private agent(name?: string, type?: string) {
		const signedIn = this.coder.signedInHarnesses();
		const agent = name
			? signedIn.find((harness) => harness.id === name && (!type || harness.type === type))
			: (signedIn.find((harness) => harness.id === this.coder.getSettings().runtime) ?? signedIn[0]);
		if (agent) return agent;
		throw new Error(
			name
				? `No signed-in agent named ${name}${type ? ` of type ${type}` : ''}. List them with action agents.`
				: 'No agent is signed in. Sign in to one in Settings > Coding.'
		);
	}

	// Sessions belong to their workspace: any chat in it can use one, and the last chat to do so gets its report.
	// A running session takes the text as a correction to its current turn; an idle one starts its next turn,
	// and so does a turn that was ending and could not take it. A turn that has not run yet gets the text added.
	async send(chatId: string, workspaceId: string, id: string, text: string): Promise<CodingSessionSummary> {
		const entry = this.owned(workspaceId, id);
		entry.chatId = chatId;
		while (this.active(entry)) {
			if (await this.coder.steer(entry.runId, text, OWNER)) {
				entry.lastEvent = `steered: ${text}`;
				entry.events.push(entry.lastEvent);
				this.onChange?.();
				return this.summary(entry);
			}
			await entry.turn;
		}
		const { pending } = entry;
		return this.summary(
			await this.begin(
				entry,
				pending
					? { ...pending, input: `${pending.input}\n\n${text}` }
					: { projectId: entry.projectId, sessionId: id, mode: 'agent', input: text }
			)
		);
	}

	async status(chatId: string, workspaceId: string, id: string, wait: boolean, signal?: AbortSignal) {
		const entry = this.owned(workspaceId, id);
		entry.chatId = chatId;
		if (wait && (entry.status === 'running' || entry.status === 'queued')) await this.wait(entry, signal);
		return this.summary(entry);
	}

	// Returns once the turn has ended, so the summary is the final one.
	async stop(workspaceId: string, id: string): Promise<CodingSessionSummary> {
		const entry = this.owned(workspaceId, id);
		if (this.halt(entry) && this.active(entry))
			await Promise.race([entry.turn, new Promise((resolve) => setTimeout(resolve, MAX_STOP_MS))]);
		return this.summary(entry, false);
	}

	// Without each session's last output, which status returns: a workspace can hold many sessions.
	list(workspaceId: string) {
		return [...this.live.values()]
			.filter((entry) => entry.workspaceId === workspaceId)
			.map((entry) => {
				const { text: _text, ...summary } = this.summary(entry, false);
				return summary;
			});
	}

	// A deleted chat's sessions keep running and stay in the workspace; their report has no chat to go to.
	detachChat(chatId: string): void {
		for (const entry of this.live.values()) if (entry.chatId === chatId) entry.chatId = '';
		this.save();
		this.onChange?.();
	}

	activity(): CodingActivity {
		return {
			sessions: [...this.live.values()]
				.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
				.map((entry) => ({
					id: entry.id,
					chatId: entry.chatId,
					workspaceId: entry.workspaceId,
					harness: entry.harnessName,
					folder: entry.folder,
					task: entry.task,
					status: entry.status,
					startedAt: entry.startedAt,
					...this.tracked(entry),
					...(entry.model ? { model: entry.model } : {}),
					...(entry.review ? { review: true } : {}),
					...(entry.lastEvent ? { lastEvent: entry.lastEvent } : {}),
					changedFiles: [...entry.changedFiles],
					...(entry.usage ? { usage: entry.usage } : {}),
					...(entry.error ? { error: entry.error } : {}),
				})),
			approvals: [...this.approvals.values()].map(({ runId: _runId, ...approval }) => approval),
		};
	}

	respond(requestId: string, approved: boolean): boolean {
		const approval = this.approvals.get(requestId);
		if (!approval) return false;
		return this.coder.respond(approval.runId, requestId, { approved }, OWNER);
	}

	log(id: string) {
		const entry = this.live.get(id);
		if (!entry) throw new Error(`Coding session '${id}' not found.`);
		return this.coder.getSession(entry.projectId, id);
	}

	// The session's latest messages, commands and tool calls, shortened for the chat agent.
	async history(workspaceId: string, id: string) {
		const entry = this.owned(workspaceId, id);
		if (!entry.projectId) return { session: id, status: entry.status, omitted: 0, blocks: [] };
		const { blocks } = await this.coder.getSession(entry.projectId, id);
		return {
			session: id,
			status: entry.status,
			omitted: Math.max(0, blocks.length - MAX_HISTORY),
			blocks: blocks.slice(-MAX_HISTORY).map((block) => {
				if (block.type === 'message') return { [block.role]: clip(block.content, 4000) };
				if (block.type === 'command')
					return {
						command: block.command,
						status: block.status,
						...(block.exitCode !== undefined ? { exitCode: block.exitCode } : {}),
						...(block.output ? { output: clip(block.output, 2000) } : {}),
					};
				return { tool: block.toolName, status: block.status };
			}),
		};
	}

	// Removes a finished session with its log and the agent's own copy of the conversation.
	async delete(workspaceId: string, id: string): Promise<void> {
		const entry = this.owned(workspaceId, id);
		if (this.unfinished(entry)) throw new Error('Stop the session first, then delete it.');
		if (entry.projectId) await this.coder.deleteSession(entry.projectId, id);
		this.live.delete(id);
		this.save();
		this.onChange?.();
	}

	// The user's controls in Activity, by session id alone.
	// Pause: ends the current turn without waking the chat; resume continues the same session.
	stopSession(id: string): boolean {
		const entry = this.live.get(id);
		return entry !== undefined && this.halt(entry);
	}

	async resume(id: string): Promise<boolean> {
		const entry = this.live.get(id);
		if (!entry || this.unfinished(entry)) return false;
		if (entry.pending) await this.begin(entry, entry.pending);
		else await this.send(entry.chatId, entry.workspaceId, id, 'Continue where you left off.');
		return true;
	}

	async message(id: string, text: string): Promise<boolean> {
		const entry = this.live.get(id);
		if (!entry) return false;
		await this.send(entry.chatId, entry.workspaceId, id, text);
		return true;
	}

	async remove(id: string): Promise<boolean> {
		const entry = this.live.get(id);
		if (!entry) return false;
		await this.delete(entry.workspaceId, id);
		return true;
	}

	private active(entry: Live): boolean {
		return entry.status === 'running' || entry.status === 'waiting';
	}

	private unfinished(entry: Live): boolean {
		return this.active(entry) || entry.status === 'queued';
	}

	// Ends the current turn, or takes a queued one out of the queue; neither wakes the chat.
	private halt(entry: Live): boolean {
		entry.stopped = true;
		if (entry.status !== 'queued') return this.active(entry) && this.coder.cancel(entry.runId, OWNER);
		entry.status = 'cancelled';
		entry.release?.();
		this.save();
		this.onChange?.();
		return true;
	}

	// One writer per path: a folder cannot hold, or sit inside, the folder of another running session.
	// Read-only sessions cannot collide, so the same task can go to two agents at once.
	// Sibling folders of one git repository share its index and branch, so they count as one path.
	private blocker({ id, folder, review }: Live): Live | undefined {
		const shared = repository(folder);
		const overlaps = (other: string): boolean =>
			other === folder || other.startsWith(folder + path.sep) || folder.startsWith(other + path.sep);
		return [...this.live.values()].find(
			(entry) =>
				entry.id !== id &&
				this.active(entry) &&
				!(review && entry.review) &&
				(overlaps(entry.folder) || (shared !== undefined && repository(entry.folder) === shared))
		);
	}

	// Runs the session's next turn, or queues it while another session holds its folder.
	private async begin(entry: Live, request: CodingRunRequest): Promise<Live> {
		if (entry.status !== 'queued' && !this.blocker(entry)) return this.run(entry, request);
		if (entry.status !== 'queued') entry.turn = new Promise<void>((resolve) => (entry.release = resolve));
		Object.assign(entry, { status: 'queued', pending: request, error: undefined, stopped: false });
		this.live.set(entry.id, entry);
		this.save();
		this.onChange?.();
		return entry;
	}

	// Starts each queued session whose folder is free, oldest session first.
	private drain(): void {
		for (const entry of this.live.values()) {
			if (entry.status !== 'queued' || !entry.pending || this.blocker(entry)) continue;
			const { release } = entry;
			// Running from here on, so one pass cannot start two sessions in a folder.
			entry.status = 'running';
			void this.run(entry, entry.pending).then(
				() => release?.(entry.turn),
				(error: unknown) => {
					Object.assign(entry, {
						status: 'failed',
						error: error instanceof Error ? error.message : 'Coding session failed.',
						reported: false,
					});
					this.save();
					this.onChange?.();
					release?.();
					this.report(entry, entry.runId);
					this.drain();
				}
			);
		}
	}

	// The running writing session of the workspace whose folder holds one of the paths.
	holder(workspaceId: string, targets: readonly string[]): { session: string; folder: string } | undefined {
		if (targets.length === 0) return undefined;
		const entry = [...this.live.values()].find(
			(entry) =>
				entry.workspaceId === workspaceId &&
				this.active(entry) &&
				!entry.review &&
				targets.some((target) => samePathOrWithin(target, entry.folder))
		);
		return entry && { session: entry.id, folder: entry.folder };
	}

	private async wait(entry: Live, signal?: AbortSignal): Promise<void> {
		let timer: NodeJS.Timeout | undefined;
		let wake: (() => void) | undefined;
		await Promise.race([
			entry.turn,
			new Promise<void>((resolve) => {
				wake = () => resolve();
				timer = setTimeout(wake, MAX_WAIT_MS);
				entry.attention.add(wake);
				signal?.addEventListener('abort', wake, { once: true });
			}),
		]);
		clearTimeout(timer);
		if (wake) {
			entry.attention.delete(wake);
			signal?.removeEventListener('abort', wake);
		}
	}

	private async run(entry: Live, request: CodingRunRequest): Promise<Live> {
		const runId = randomUUID();
		let started!: () => void;
		const ready = new Promise<void>((resolve) => (started = resolve));
		const emit = (event: CodingResponseEvent): void => {
			if (event.type === 'status' && event.status === 'started') {
				Object.assign(entry, {
					projectId: event.projectId,
					pending: undefined,
					runId,
					status: 'running',
					text: '',
					error: undefined,
					declined: [],
					questions: [],
					reported: false,
					stopped: false,
				});
				// Only a session that started is kept: a start that fails before this leaves nothing behind.
				this.live.set(entry.id, entry);
				this.save();
				started();
			}
			if (entry.runId === runId) this.record(entry, event);
		};
		const sent = this.coder.send(OWNER, runId, request, emit);
		// A read-only session never waits on the user, so its turn has a time limit; a coding session has none.
		const limit = entry.review
			? setTimeout(() => {
					if (entry.runId === runId)
						entry.error = `Stopped at the ${MAX_REVIEW_MINUTES}-minute limit of a read-only session.`;
					this.coder.cancel(runId, OWNER);
				}, MAX_REVIEW_MINUTES * 60_000)
			: undefined;
		const turn = sent.then(
			() => {
				if (entry.runId === runId && entry.status === 'running') entry.status = 'idle';
			},
			(error: unknown) => {
				if (entry.runId !== runId || !this.active(entry)) return;
				entry.status = 'failed';
				entry.error = error instanceof Error ? error.message : 'Coding session failed.';
			}
		).finally(() => {
			clearTimeout(limit);
			this.drain();
			this.save();
			this.onChange?.();
			this.report(entry, runId);
		});
		await Promise.race([ready, sent]);
		entry.turn = turn;
		return entry;
	}

	// A tool call waiting on this turn reports it first; otherwise the owning chat is woken.
	private report(entry: Live, runId: string): void {
		setTimeout(() => {
			if (!entry.chatId || entry.runId !== runId || entry.reported || entry.stopped) return;
			if (this.live.get(entry.id) !== entry || this.unfinished(entry)) return;
			entry.reported = true;
			const others = [...this.live.values()]
				.filter((other) => other.id !== entry.id && other.chatId === entry.chatId && this.unfinished(other))
				.map((other) => other.id);
			this.onSettled?.(
				entry.chatId,
				entry.workspaceId,
				`The coding session you started has ended. Tell the user what it did and how to continue.${others.length ? ` Sessions of this chat still running or queued: ${others.join(', ')}. Each reports here when it ends, so give the combined result after the last one.` : ''} Result: ${JSON.stringify(this.summary(entry))}`
			);
		}, 1000);
	}

	private record(entry: Live, event: CodingResponseEvent): void {
		entry.lastEventAt = new Date().toISOString();
		const note = (line: string): void => {
			entry.lastEvent = line;
			entry.events.push(line);
			if (entry.events.length > MAX_EVENTS) entry.events.shift();
		};
		if (event.type === 'text-delta') {
			entry.text = (entry.text + event.delta).slice(-MAX_TEXT);
			this.taps.get(entry.id)?.(event.delta);
		}
		if (event.type === 'text-delta' || event.type === 'thinking-delta' || event.type === 'command-output') {
			// ponytail: streamed output shows in Activity as a sign of life every few seconds, not on each word.
			if (Date.now() - this.refreshed > 5000) {
				this.refreshed = Date.now();
				this.onChange?.();
			}
			return;
		}
		if (event.type === 'usage') {
			// A crashed turn can report zeros; the totals it had before stand.
			if (event.inputTokens + event.outputTokens === 0) return;
			const { inputTokens, outputTokens, cachedTokens, cost } = event;
			entry.usage = {
				inputTokens,
				outputTokens,
				...(cachedTokens ? { cachedTokens } : {}),
				...(cost ? { cost } : {}),
			};
		}
		if (event.type === 'command-start') note(`ran ${event.command}`);
		else if (event.type === 'tool-end' && event.paths?.length) {
			const files = event.paths.map((file) =>
				path.isAbsolute(file) ? path.relative(entry.folder, file) : file
			);
			for (const file of files) entry.changedFiles.add(file);
			note(`changed ${files.join(', ')}`);
		} else if (event.type === 'interaction' && event.kind === 'input') {
			// Questions go back to the chat agent, which asks the user and replies with send.
			entry.questions.push(...(event.questions ?? []).map((question) => question.question));
			this.coder.respond(event.runId, event.requestId, { approved: false }, OWNER);
		} else if (event.type === 'interaction') {
			const approval = {
				requestId: event.requestId,
				runId: event.runId,
				session: entry.id,
				harness: entry.harnessName,
				folder: entry.folder,
				toolName: event.toolName,
				summary: describe(event.input),
			};
			this.approvals.set(event.requestId, approval);
			entry.status = 'waiting';
			for (const wake of entry.attention) wake();
			this.onApproval?.(approval);
		} else if (event.type === 'interaction-resolved') {
			const approval = this.approvals.get(event.requestId);
			this.approvals.delete(event.requestId);
			if (approval && !event.approved) entry.declined.push(`${approval.toolName}: ${approval.summary}`);
			if (entry.status === 'waiting' && ![...this.approvals.values()].some((item) => item.session === entry.id))
				entry.status = 'running';
		} else if (event.type === 'status' && event.status === 'cancelled') entry.status = 'cancelled';
		else if (event.type === 'error') {
			entry.status = 'failed';
			entry.error = event.message;
		}
		this.onChange?.();
	}

	// A run still going when the app closed is cancelled; its session can be continued with send.
	// A queued run keeps its place and starts once its folder is free. An unreadable file is set aside.
	private load(): Map<string, Live> {
		const live = new Map<string, Live>();
		if (!existsSync(this.file)) return live;
		let sessions: Saved[];
		try {
			sessions = JSON.parse(readSealed(this.file)) as Saved[];
		} catch (error) {
			console.error('[coding] Could not read the saved sessions; moved them aside', error);
			renameSync(this.file, `${this.file}.corrupt`);
			return live;
		}
		for (const saved of sessions)
			live.set(saved.id, {
				...saved,
				status:
					saved.status === 'queued' && saved.pending
						? 'queued'
						: ['running', 'waiting', 'queued'].includes(saved.status)
							? 'cancelled'
							: saved.status,
				changedFiles: new Set(saved.changedFiles),
				turn: Promise.resolve(),
				attention: new Set(),
				reported: true,
			});
		return live;
	}

	// ponytail: one file for every session, rewritten when a turn starts or ends; split it per session if it grows large.
	private save(): void {
		const saved: Saved[] = [...this.live.values()].map(
			({ turn: _turn, attention: _attention, reported: _reported, release: _release, ...entry }) => ({
				...entry,
				changedFiles: [...entry.changedFiles],
			})
		);
		writeFileAtomic(this.file, seal(JSON.stringify(saved)));
	}

	private summary(entry: Live, drain = true): CodingSessionSummary {
		const events = [...entry.events];
		if (drain) entry.events = [];
		if (!this.active(entry)) entry.reported = true;
		return {
			session: entry.id,
			status: entry.status,
			harness: entry.harness,
			...(entry.model ? { model: entry.model } : {}),
			...(entry.effort ? { effort: entry.effort } : {}),
			folder: entry.folder,
			task: entry.task,
			...this.tracked(entry),
			text: entry.text,
			events,
			changedFiles: [...entry.changedFiles],
			declined: [...entry.declined],
			questions: [...entry.questions],
			...(entry.usage ? { usage: { ...entry.usage, billing: 'external' } } : {}),
			...(entry.error ? { error: entry.error } : {}),
		};
	}

	// What a queued session waits for, and when the session last gave a sign of life.
	private tracked(entry: Live): { waitsFor?: string; lastEventAt?: string } {
		const ahead = entry.status === 'queued' ? this.blocker(entry)?.id : undefined;
		return {
			...(ahead ? { waitsFor: ahead } : {}),
			...(entry.lastEventAt ? { lastEventAt: entry.lastEventAt } : {}),
		};
	}

	private owned(workspaceId: string, id: string): Live {
		const entry = this.live.get(id);
		if (!entry || entry.workspaceId !== workspaceId) throw new Error(`Coding session '${id}' not found.`);
		return entry;
	}

	private folder(raw: string): string {
		const folder = realpathSync(raw);
		const home = realpathSync(homedir());
		if (folder === path.parse(folder).root || home === folder || home.startsWith(folder + path.sep))
			throw new Error('Choose a project folder, not your home folder or the disk root.');
		return folder;
	}
}

function describe(input: unknown): string {
	if (input && typeof input === 'object') {
		const value = input as Record<string, unknown>;
		const command = value.command ?? value.reason ?? value.path;
		if (typeof command === 'string') return command;
		if (Array.isArray(command)) return command.join(' ');
	}
	return JSON.stringify(input ?? {});
}
