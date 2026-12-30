import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import path from 'node:path';
import { existsSync, realpathSync, renameSync } from 'node:fs';
import type {
	CodingActivity,
	CodingActivityApproval,
	CodingActivityStatus,
	CoderInteraction,
	CoderInteractionResponse,
	CodingFile,
	CodingModes,
	CodingResponseEvent,
	CodingRunRequest,
	CodingSettings,
	CodingThinkingLevel,
	CodingUsage,
} from '../../shared/coding_types';
import { writeFileAtomic } from '../browser/write';
import { readSealed } from '../vault/read';
import { toError } from '../ipc/core/error';
import { isVaultLocked } from '../vault/locked';
import { seal } from '../vault/seal';
import type { Coder } from './coding';
import type { HostTools } from './host/protocol';
import { codingSessionsLocation } from './location';
import { repository } from './repository';
import { samePathOrWithin } from '../agent/permissions/same_path_or_within';
import { phrase } from '../phrase';

const OWNER = -1;
const MAX_TEXT = 12_000;
const MAX_EVENTS = 50;
const MAX_REVIEW_MINUTES = 30;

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
	reported: boolean;
	stopped: boolean;
	release?: (turn?: Promise<void>) => void;
	// The lines a bot's session has had of what goes ahead of its tasks, so a later task brings only the new ones;
	// a command sent first goes without them.
	given?: string[];
	// Added to the agent's own system prompt on every turn.
	system?: string;
	// A bot's session: it works in the workspace's files beside the other bot sessions, so it neither waits for the folder nor holds it.
	bot?: boolean;
	// A bot's current choice of asking first or not, applied to the session on its next turn.
	toolMode?: 'coding' | 'auto';
	// A bot's current modes, applied the same way.
	modes?: CodingModes;
}

type Saved = Omit<Live, 'changedFiles' | 'turn' | 'reported' | 'release'> & { changedFiles: string[] };

export interface CodingStart {
	readonly name?: string;
	readonly type?: string;
	readonly folder: string;
	readonly task: string;
	readonly review?: boolean;
	readonly model?: string;
	readonly effort?: CodingThinkingLevel;
	// Whether the agent asks before it changes files and runs commands; the agent's own setting when left out.
	readonly toolMode?: 'coding' | 'auto';
	readonly modes?: CodingModes;
	readonly workspaceId?: string;
	// The session's id when the caller picks it; a bot's chat and its coding session share one.
	readonly id?: string;
	// Sent ahead of the task, and left out of the task Activity shows.
	readonly instructions?: string;
	// Images and PDFs sent with the task.
	readonly files?: readonly CodingFile[];
	// Added to the agent's own system prompt on every turn of the session.
	readonly system?: string;
	// A bot's session, which shares its folder with the other bot sessions.
	readonly bot?: boolean;
}


// The chat of a bot that runs on a coding agent: it shows the agent's words as they come and, when its user is in it,
// answers what the agent asks; without ask, or when it takes no request now, they wait in Activity. tools: the app's own, which it
// offers the agent.
export interface BotChat {
	readonly tools?: HostTools;
	text(delta: string): void;
	ask?(request: CoderInteraction): Promise<CoderInteractionResponse> | undefined;
}

// Coding-agent sessions the chat agent starts and manages in the background.
export class CodingSessions {
	private loaded?: Map<string, Live>;
	private readonly approvals = new Map<string, CodingActivityApproval & { runId: string }>();
	private readonly taps = new Map<string, BotChat>();
	private refreshed = 0;
	onChange?: () => void;
	onApproval?: (approval: CodingActivityApproval) => void;
	// Told when a session begins to wait for an approval in Activity, so that what is queued behind its chat starts.
	readonly waits = new Set<() => void>();
	onSettled?: (chatId: string, workspaceId: string, report: string) => void;

	constructor(
		private readonly coder: Coder,
		private readonly file = path.join(codingSessionsLocation(), 'activity.json')
	) {}

	// Read on first use, not at startup: the vault key can only be read once the app is ready.
	private get live(): Map<string, Live> {
		if (this.loaded) return this.loaded;
		// Without the vault key the saved sessions stay as they are until it can be read.
		if (isVaultLocked()) return new Map();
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

	async check(name: string): Promise<string | undefined> {
		return this.coder.listModels(name).then(
			() => undefined,
			(error: unknown) => toError(error, 'It could not be asked.').message
		);
	}

	// The models a signed-in agent can run, for start's model field.
	async models(name?: string) {
		const catalog = await this.coder.listModels(this.agent(name).id);
		return catalog.providers.flatMap((provider) => provider.models.map(({ id, name: title }) => ({ id, name: title })));
	}

	async start(chatId: string, request: CodingStart): Promise<CodingSessionSummary> {
		const folder = this.folder(request.folder);
		const agent = this.agent(request.name, request.type);
		if (request.model && !(await this.models(agent.id)).some((model) => model.id === request.model))
			throw new Error(phrase('agentModelGone', { name: agent.name, model: request.model }));
		const saved = this.coder.getSettings(agent.id);
		const settings: CodingSettings = {
			...saved,
			modelId: request.model ?? saved.modelId,
			toolMode: request.review ? 'read-only' : (request.toolMode ?? saved.toolMode) === 'auto' ? 'auto' : 'coding',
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
					...(request.system ? { system: request.system } : {}),
					...(request.bot ? { bot: true } : {}),
					...(request.modes ? { modes: request.modes } : {}),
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
					reported: false,
					stopped: false,
				},
				{
					projectId: '',
					sessionId: id,
					mode: 'agent',
					input: request.instructions ? `${request.instructions}\n\n${request.task}` : request.task,
					...(request.files?.length ? { files: request.files } : {}),
					workingDirectory: folder,
					settings,
				}
			)
		);
	}

	// One turn of a chat that runs on a coding agent, a bot's or the main agent's, in the session that carries its chat's id; returns once the turn has ended.
	// No chat is woken: the caller has the result. system joins the agent's system prompt on every turn; the instructions go whole ahead
	// of the first task and after that only their new lines, the note ahead of every task.
	// A task that starts with a slash is one of the agent's own commands and goes as it is, since anything ahead of it would make it plain text.
	// attach: the turn ran on in the agents daemon while the app was closed, and is followed from there; it takes no new task.
	// ponytail: a chat whose bot moved to another agent or folder starts over there without the old agent's context; replay the chat if that is missed.
	async turn(
		request: CodingStart & { id: string; name: string; workspaceId: string; note?: string; attach?: boolean },
		chat: BotChat,
		signal: AbortSignal
	): Promise<CodingSessionSummary> {
		const known = this.live.get(request.id);
		if (
			known &&
			!request.attach &&
			(known.harness !== request.name ||
				known.workspaceId !== request.workspaceId ||
				known.folder !== this.folder(request.folder) ||
				// Its record was damaged or lost, so it can only start over.
				(known.projectId && !this.coder.hasSession(known.id)))
		)
			await this.delete(known.workspaceId, known.id);
		// A record that lost its entry here, as when the saved list was damaged, would refuse the new session.
		if (!known && this.loaded) await this.coder.dropSession(request.id);
		this.taps.set(request.id, chat);
		try {
			const { note, attach, ...start } = request;
			const command = /^\/[a-z][\w:-]*(\s|$)/i.test(request.task);
			const current = this.live.get(request.id);
			// The bot's model and effort as they are now, the agent's own in Settings > Coding when it has none.
			const saved = this.coder.getSettings(request.name);
			if (current && !attach)
				Object.assign(current, {
					system: request.system,
					bot: true,
					...(command ? {} : { task: request.task }),
					toolMode: request.toolMode ?? (saved.toolMode === 'auto' ? 'auto' : 'coding'),
					modes: request.modes,
					model: request.model || saved.modelId || undefined,
					effort: request.effort ?? saved.thinkingLevel,
				});
			const lines = (request.instructions ?? '').split('\n').filter((line) => line.trim());
			const fresh = lines.filter((line) => !current?.given?.includes(line));
			const brief = !current?.given ? request.instructions : fresh.length ? `## Memory, new since your last turn\n${fresh.join('\n')}` : '';
			const ahead = command ? '' : [brief, note].filter(Boolean).join('\n\n');
			if (current && attach) await this.run(current, { projectId: current.projectId, sessionId: current.id, mode: 'agent', input: '' }, true);
			else if (current) await this.send('', request.workspaceId, request.id, ahead ? `${ahead}\n\n${request.task}` : request.task, request.files);
			else await this.start('', { ...start, instructions: ahead, bot: true });
			const entry = this.owned(request.workspaceId, request.id);
			const stop = (): void => void this.halt(entry);
			signal.addEventListener('abort', stop, { once: true });
			if (signal.aborted) stop();
			await entry.turn.finally(() => signal.removeEventListener('abort', stop));
			if (!command && !attach && entry.status === 'idle') {
				entry.given = lines;
				this.save();
			}
			return this.summary(entry);
		} finally {
			this.taps.delete(request.id);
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
				? `No signed-in agent named ${name}${type ? ` of type ${type}` : ''}. Sign in to it in Settings > Coding.`
				: phrase('codingNoneSignedIn')
		);
	}

	// Sessions belong to their workspace: any chat in it can use one, and the last chat to do so gets its report.
	// A running session takes the text as a correction to its current turn; an idle one starts its next turn,
	// and so does a turn that was ending and could not take it. A turn that has not run yet gets the text added.
	// Text with files waits for the running turn to end, since a correction carries only text.
	async send(chatId: string, workspaceId: string, id: string, text: string, files: readonly CodingFile[] = []): Promise<CodingSessionSummary> {
		const entry = this.owned(workspaceId, id);
		entry.chatId = chatId;
		while (this.active(entry)) {
			if (!files.length && (await this.steer(entry, text))) return this.summary(entry);
			await entry.turn;
		}
		const { pending } = entry;
		return this.summary(
			await this.begin(
				entry,
				pending
					? { ...pending, input: `${pending.input}\n\n${text}`, files: [...(pending.files ?? []), ...files] }
					: { projectId: entry.projectId, sessionId: id, mode: 'agent', input: text, files }
			)
		);
	}

	// Whether the agents daemon has a turn of the session, which goes on, or went on to its end, without the app.
	holds(id: string): boolean {
		return this.coder.holds(this.live.get(id)?.runId ?? '');
	}

	// Ends the turn the agents daemon has of a session when nobody follows it.
	endTurn(id: string): void {
		this.coder.endTurn(this.live.get(id)?.runId ?? '');
	}

	// Ends the turns the agents daemon went on with while the app was closed but for those of these sessions, or all it has.
	endHeld(but?: readonly string[]): void {
		this.coder.endHeld(but && new Set(but.map((id) => this.live.get(id)?.runId ?? '')));
	}

	// A deleted chat's sessions keep running and stay in the workspace; their report has no chat to go to.
	detachChat(chatId: string): void {
		for (const entry of this.live.values()) if (entry.chatId === chatId) entry.chatId = '';
		this.save();
		this.onChange?.();
	}

	// A chat's sessions go with it to its new workspace.
	moveChat(chatId: string, workspaceId: string): void {
		const moved = [...this.live.values()].filter((entry) => entry.id === chatId || entry.chatId === chatId);
		if (!moved.length) return;
		for (const entry of moved) entry.workspaceId = workspaceId;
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
					...(entry.bot ? { bot: true } : {}),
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
		if (!entry) throw new Error(phrase('codingSessionMissing', { id }));
		return this.coder.getSession(entry.projectId, id);
	}

	// Removes a finished session with its log and the agent's own copy of the conversation.
	async delete(workspaceId: string, id: string): Promise<void> {
		const entry = this.owned(workspaceId, id);
		this.checkHeld(entry);
		if (this.unfinished(entry)) throw new Error(phrase('codingStopFirst'));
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
		if (!entry || entry.bot || this.unfinished(entry)) return false;
		this.checkHeld(entry);
		if (entry.pending) await this.begin(entry, entry.pending);
		else await this.send(entry.chatId, entry.workspaceId, id, 'Continue where you left off.');
		return true;
	}

	async message(id: string, text: string): Promise<boolean> {
		const entry = this.live.get(id);
		if (!entry) return false;
		this.checkHeld(entry);
		if (!entry.bot) await this.send(entry.chatId, entry.workspaceId, id, text);
		else if (!this.active(entry) || !(await this.steer(entry, text))) throw new Error(phrase('codingNotTaken'));
		return true;
	}

	async remove(id: string): Promise<boolean> {
		const entry = this.live.get(id);
		if (!entry) return this.loaded !== undefined && this.coder.dropSession(id);
		await this.delete(entry.workspaceId, id);
		return true;
	}

	private active(entry: Live): boolean {
		return entry.status === 'running' || entry.status === 'waiting';
	}

	private async steer(entry: Live, text: string): Promise<boolean> {
		if (!(await this.coder.steer(entry.runId, text, OWNER))) return false;
		entry.lastEvent = `steered: ${text}`;
		entry.events.push(entry.lastEvent);
		this.onChange?.();
		return true;
	}

	// Right after a start of the app the agents daemon may still run a session's turn that nobody follows yet: another turn would
	// work beside it in the same folder.
	private checkHeld(entry: Live): void {
		if (this.holds(entry.id) && !this.unfinished(entry)) throw new Error(phrase('codingStillWorks'));
	}

	private unfinished(entry: Live): boolean {
		return this.active(entry) || entry.status === 'queued';
	}

	private untapped(): Live[] {
		return [...(this.loaded?.values() ?? [])].filter((entry) => !entry.stopped && !this.taps.has(entry.id));
	}

	get unfinishedSessions(): number {
		return this.untapped().filter((entry) => this.unfinished(entry)).length;
	}

	get busy(): boolean {
		return this.untapped().some((entry) => entry.status === 'running');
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
	private blocker({ id, folder, review, bot }: Live): Live | undefined {
		if (bot) return undefined;
		const shared = repository(folder);
		const overlaps = (other: string): boolean =>
			other === folder || other.startsWith(folder + path.sep) || folder.startsWith(other + path.sep);
		return [...this.live.values()].find(
			(entry) =>
				entry.id !== id &&
				this.active(entry) &&
				!entry.bot &&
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
						error: error instanceof Error ? error.message : phrase('codingSessionFailed'),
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
				!entry.bot &&
				!entry.review &&
				targets.some((target) => samePathOrWithin(target, entry.folder))
		);
		return entry && { session: entry.id, folder: entry.folder };
	}

	private async run(entry: Live, request: CodingRunRequest, attach = false): Promise<Live> {
		const runId = attach ? entry.runId : randomUUID();
		const chat = this.taps.get(entry.id);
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
		const sent = this.coder.send(
			OWNER,
			runId,
			attach
				? request
				: {
						...request,
						...(entry.system ? { system: entry.system } : {}),
						...(entry.toolMode ? { toolMode: entry.toolMode } : {}),
						...(entry.bot ? { modelId: entry.model ?? '' } : {}),
						...(entry.bot && entry.effort ? { thinkingLevel: entry.effort } : {}),
						...(entry.modes ? { modes: entry.modes } : {}),
					},
			emit,
			// A turn a bot's chat waits on goes on when the app closes, and the chat with it at the next start.
			chat ? { attach, ...(chat.tools ? { tools: chat.tools } : {}) } : undefined
		);
		// A read-only session never waits on the user, so its turn has a time limit; a coding session has none.
		const limit = entry.review
			? setTimeout(() => {
					if (entry.runId === runId)
						entry.error = phrase('codingReviewLimit', { MAX_REVIEW_MINUTES });
					this.coder.cancel(runId, OWNER);
				}, MAX_REVIEW_MINUTES * 60_000)
			: undefined;
		const turn = sent.then(
			({ output }) => {
				if (entry.runId !== runId) return;
				// A command the agent answers by itself, such as its context usage, writes nothing as it goes; its answer is the result.
				if (!entry.text && output) this.record(entry, { type: 'text-delta', delta: output, runId, projectId: entry.projectId, sessionId: entry.id });
				if (entry.status === 'running') entry.status = 'idle';
			},
			(error: unknown) => {
				if (entry.runId !== runId || !this.active(entry)) return;
				entry.status = 'failed';
				entry.error = error instanceof Error ? error.message : phrase('codingSessionFailed');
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
			this.taps.get(entry.id)?.text(event.delta);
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
		const asked = event.type === 'interaction' ? this.taps.get(entry.id)?.ask?.(event) : undefined;
		if (event.type === 'command-start') note(`ran ${event.command}`);
		else if (event.type === 'tool-end' && event.paths?.length) {
			const files = event.paths.map((file) =>
				path.isAbsolute(file) ? path.relative(entry.folder, file) : file
			);
			for (const file of files) entry.changedFiles.add(file);
			note(`changed ${files.join(', ')}`);
		} else if (event.type === 'interaction' && asked) {
			entry.status = 'waiting';
			void asked
				.catch((): CoderInteractionResponse => ({ approved: false }))
				.then((response) => this.coder.respond(event.runId, event.requestId, response, OWNER));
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
			this.onApproval?.(approval);
			for (const told of this.waits) told();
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
				reported: true,
			});
		return live;
	}

	// ponytail: one file for every session, rewritten when a turn starts or ends; split it per session if it grows large.
	private save(): void {
		const saved: Saved[] = [...this.live.values()].map(
			({ turn: _turn, reported: _reported, release: _release, ...entry }) => ({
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
		if (!entry || entry.workspaceId !== workspaceId) throw new Error(phrase('codingSessionMissing', { id }));
		return entry;
	}

	private folder(raw: string): string {
		const folder = realpathSync(raw);
		const home = realpathSync(homedir());
		if (folder === path.parse(folder).root || home === folder || home.startsWith(folder + path.sep))
			throw new Error(phrase('codingFolder'));
		return folder;
	}
}

function describe(input: unknown): string {
	if (input && typeof input === 'object') {
		const value = input as Record<string, unknown>;
		const command = value.command ?? value.path;
		const said = [Array.isArray(command) ? command.join(' ') : command, value.reason].filter((part) => typeof part === 'string');
		if (said.length) return said.join(' · ');
	}
	return JSON.stringify(input ?? {});
}
