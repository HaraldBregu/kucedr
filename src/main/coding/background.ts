import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import path from 'node:path';
import { existsSync, realpathSync } from 'node:fs';
import type {
	CodingActivity,
	CodingActivityApproval,
	CodingActivityStatus,
	CodingResponseEvent,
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

export interface CodingSessionSummary {
	readonly session: string;
	readonly status: CodingActivityStatus;
	readonly harness: string;
	readonly model?: string;
	readonly effort?: CodingThinkingLevel;
	readonly folder: string;
	readonly task: string;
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
	changedFiles: Set<string>;
	declined: string[];
	questions: string[];
	usage?: CodingUsage;
	error?: string;
	turn: Promise<void>;
	attention: Set<() => void>;
	reported: boolean;
	stopped: boolean;
}

type Saved = Omit<Live, 'changedFiles' | 'turn' | 'attention' | 'reported'> & { changedFiles: string[] };

export interface CodingStart {
	readonly name?: string;
	readonly type?: string;
	readonly folder: string;
	readonly task: string;
	readonly review?: boolean;
	readonly model?: string;
	readonly effort?: CodingThinkingLevel;
	readonly workspaceId?: string;
}

const MAX_HISTORY = 60;
const clip = (text: string, size: number): string => (text.length > size ? `…${text.slice(-size)}` : text);

// Coding-agent sessions the chat agent starts and manages in the background.
export class CodingSessions {
	private loaded?: Map<string, Live>;
	private readonly approvals = new Map<string, CodingActivityApproval & { runId: string }>();
	onChange?: () => void;
	onApproval?: (approval: CodingActivityApproval) => void;
	onSettled?: (chatId: string, workspaceId: string, report: string) => void;

	constructor(
		private readonly coder: Coder,
		private readonly file = path.join(codingSessionsLocation(), 'activity.json')
	) {}

	// Read on first use, not at startup: the vault key can only be read once the app is ready.
	private get live(): Map<string, Live> {
		return (this.loaded ??= this.load());
	}

	agents() {
		return this.coder.signedInHarnesses().map((harness) => ({
			name: harness.id,
			type: harness.type,
			title: harness.name,
			canSteer: true,
			canReview: true,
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
		// Checked after the last wait, so two starts in one folder cannot both get through.
		this.claim(folder, request.review);
		const settings = this.coder.getSettings(agent.id);
		return this.summary(
			await this.run(chatId, request.workspaceId ?? '', {
				task: request.task,
				request: {
					projectId: '',
					mode: 'agent',
					input: request.task,
					workingDirectory: folder,
					settings: {
						...settings,
						modelId: request.model ?? settings.modelId,
						toolMode: request.review ? 'read-only' : settings.toolMode === 'auto' ? 'auto' : 'coding',
						thinkingLevel: request.effort ?? settings.thinkingLevel,
					},
				},
			})
		);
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
	// and so does a turn that was ending and could not take it.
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
		this.claim(entry.folder, entry.review, id);
		return this.summary(
			await this.run(chatId, entry.workspaceId, {
				task: entry.task,
				entry,
				request: { projectId: entry.projectId, sessionId: id, mode: 'agent', input: text },
			})
		);
	}

	async status(chatId: string, workspaceId: string, id: string, wait: boolean, signal?: AbortSignal) {
		const entry = this.owned(workspaceId, id);
		entry.chatId = chatId;
		if (wait && entry.status === 'running') await this.wait(entry, signal);
		return this.summary(entry);
	}

	stop(workspaceId: string, id: string): CodingSessionSummary {
		const entry = this.owned(workspaceId, id);
		entry.stopped = true;
		if (this.active(entry)) this.coder.cancel(entry.runId, OWNER);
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
		if (this.active(entry)) throw new Error('Stop the session first, then delete it.');
		await this.coder.deleteSession(entry.projectId, id);
		this.live.delete(id);
		this.save();
		this.onChange?.();
	}

	// Pause: ends the current turn without waking the chat; resume continues the same session.
	stopSession(id: string): boolean {
		const entry = this.live.get(id);
		if (!entry || !this.active(entry)) return false;
		entry.stopped = true;
		return this.coder.cancel(entry.runId, OWNER);
	}

	async resume(id: string): Promise<boolean> {
		const entry = this.live.get(id);
		if (!entry || this.active(entry)) return false;
		await this.send(entry.chatId, entry.workspaceId, id, 'Continue where you left off.');
		return true;
	}

	private active(entry: Live): boolean {
		return entry.status === 'running' || entry.status === 'waiting';
	}

	// One writer per path: a folder cannot hold, or sit inside, the folder of another running session.
	// Read-only sessions cannot collide, so the same task can go to two agents at once.
	// Sibling folders of one git repository share its index and branch, so they count as one path.
	private claim(folder: string, review?: boolean, id?: string): void {
		const shared = repository(folder);
		const overlaps = (other: string): boolean =>
			other === folder || other.startsWith(folder + path.sep) || folder.startsWith(other + path.sep);
		const running = [...this.live.values()].find(
			(entry) =>
				entry.id !== id &&
				this.active(entry) &&
				!(review && entry.review) &&
				(overlaps(entry.folder) || (shared !== undefined && repository(entry.folder) === shared))
		);
		if (running)
			throw new Error(
				overlaps(running.folder)
					? `Session ${running.id} is already running in ${running.folder}.`
					: `Session ${running.id} is already running in ${running.folder}, in the same git repository (${shared}).`
			);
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

	private async run(
		chatId: string,
		workspaceId: string,
		{ task, entry, request }: { task: string; entry?: Live; request: Parameters<Coder['send']>[2] }
	): Promise<Live> {
		const runId = randomUUID();
		let current = entry;
		let started!: (live: Live) => void;
		const ready = new Promise<Live>((resolve) => (started = resolve));
		const emit = (event: CodingResponseEvent): void => {
			if (event.type === 'status' && event.status === 'started') {
				current ??= {
					id: event.sessionId,
					chatId,
					workspaceId,
					harness: request.settings?.runtime ?? '',
					harnessName:
						this.coder.listHarnesses().find((item) => item.id === request.settings?.runtime)?.name ??
						request.settings?.runtime ??
						'',
					...(request.settings?.modelId ? { model: request.settings.modelId } : {}),
					...(request.settings ? { effort: request.settings.thinkingLevel } : {}),
					folder: request.workingDirectory ?? '',
					task,
					...(request.settings?.toolMode === 'read-only' ? { review: true } : {}),
					projectId: event.projectId,
					runId,
					status: 'running',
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
				};
				Object.assign(current, {
					runId,
					status: 'running',
					text: '',
					error: undefined,
					declined: [],
					questions: [],
					reported: false,
					stopped: false,
				});
				this.live.set(current.id, current);
				this.save();
				started(current);
			}
			if (current?.runId === runId) this.record(current, event);
		};
		const sent = this.coder.send(OWNER, runId, request, emit);
		// A read-only session never waits on the user, so its turn has a time limit; a coding session has none.
		const limit =
			(entry?.review ?? request.settings?.toolMode === 'read-only')
				? setTimeout(() => {
						if (current?.runId === runId)
							current.error = `Stopped at the ${MAX_REVIEW_MINUTES}-minute limit of a read-only session.`;
						this.coder.cancel(runId, OWNER);
					}, MAX_REVIEW_MINUTES * 60_000)
				: undefined;
		const turn = sent.then(
			() => {
				if (current?.runId === runId && current.status === 'running') current.status = 'idle';
			},
			(error: unknown) => {
				if (current?.runId !== runId || !this.active(current)) return;
				current.status = 'failed';
				current.error = error instanceof Error ? error.message : 'Coding session failed.';
			}
		).finally(() => {
			clearTimeout(limit);
			this.save();
			this.onChange?.();
			// A tool call waiting on this turn reports it first; otherwise the owning chat is woken.
			setTimeout(() => {
				if (!current?.chatId || current.runId !== runId || current.reported || current.stopped) return;
				if (this.live.get(current.id) !== current || this.active(current)) return;
				current.reported = true;
				const { id, chatId: chat } = current;
				const others = [...this.live.values()]
					.filter((entry) => entry.id !== id && entry.chatId === chat && this.active(entry))
					.map((entry) => entry.id);
				this.onSettled?.(
					current.chatId,
					current.workspaceId,
					`The coding session you started has ended. Tell the user what it did and how to continue.${others.length ? ` Sessions of this chat still running: ${others.join(', ')}. Each reports here when it ends, so give the combined result after the last one.` : ''} Result: ${JSON.stringify(this.summary(current))}`
				);
			}, 1000);
		});
		const live = await Promise.race([ready, sent.then(() => ready)]);
		live.turn = turn;
		return live;
	}

	private record(entry: Live, event: CodingResponseEvent): void {
		const note = (line: string): void => {
			entry.lastEvent = line;
			entry.events.push(line);
			if (entry.events.length > MAX_EVENTS) entry.events.shift();
		};
		if (event.type === 'text-delta') {
			entry.text = (entry.text + event.delta).slice(-MAX_TEXT);
			return;
		}
		if (event.type === 'thinking-delta' || event.type === 'command-output') return;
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
	private load(): Map<string, Live> {
		const live = new Map<string, Live>();
		if (!existsSync(this.file)) return live;
		for (const saved of JSON.parse(readSealed(this.file)) as Saved[])
			live.set(saved.id, {
				...saved,
				status: saved.status === 'running' || saved.status === 'waiting' ? 'cancelled' : saved.status,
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
			({ turn: _turn, attention: _attention, reported: _reported, ...entry }) => ({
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
			text: entry.text,
			events,
			changedFiles: [...entry.changedFiles],
			declined: [...entry.declined],
			questions: [...entry.questions],
			...(entry.usage ? { usage: { ...entry.usage, billing: 'external' } } : {}),
			...(entry.error ? { error: entry.error } : {}),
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
