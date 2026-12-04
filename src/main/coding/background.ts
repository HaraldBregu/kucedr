import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import path from 'node:path';
import { realpathSync } from 'node:fs';
import type { CodingResponseEvent } from '../../shared/coding_types';
import type { Coder } from './coding';

const OWNER = -1;
const MAX_TEXT = 12_000;
const MAX_EVENTS = 50;
export const MAX_WAIT_MS = 510_000;

export type CodingSessionStatus = 'running' | 'idle' | 'cancelled' | 'failed';

export interface CodingSessionSummary {
	readonly session: string;
	readonly status: CodingSessionStatus;
	readonly harness: string;
	readonly folder: string;
	readonly task: string;
	readonly text: string;
	readonly events: readonly string[];
	readonly changedFiles: readonly string[];
	readonly declined: readonly string[];
	readonly questions: readonly string[];
	readonly error?: string;
}

interface Live {
	id: string;
	chatId: string;
	harness: string;
	folder: string;
	task: string;
	projectId: string;
	runId: string;
	status: CodingSessionStatus;
	text: string;
	events: string[];
	changedFiles: Set<string>;
	declined: string[];
	questions: string[];
	error?: string;
	turn: Promise<void>;
}

export interface CodingStart {
	readonly harness?: string;
	readonly folder: string;
	readonly task: string;
	readonly review?: boolean;
}

// Coding-agent sessions the chat agent starts and manages in the background.
export class CodingSessions {
	private readonly live = new Map<string, Live>();

	constructor(private readonly coder: Coder) {}

	harnesses() {
		return this.coder.listHarnesses().map((harness) => ({
			id: harness.id,
			name: harness.name,
			canSteer: false,
			canReview: true,
		}));
	}

	available(): boolean {
		return this.coder.listHarnesses().length > 0;
	}

	async start(chatId: string, request: CodingStart): Promise<CodingSessionSummary> {
		const folder = this.folder(request.folder);
		const running = [...this.live.values()].find(
			(entry) => entry.status === 'running' && entry.folder === folder
		);
		if (running) throw new Error(`Session ${running.id} is already running in ${folder}.`);
		const settings = this.coder.getSettings(request.harness);
		return this.summary(
			await this.run(chatId, {
				task: request.task,
				request: {
					projectId: '',
					mode: 'agent',
					input: request.task,
					workingDirectory: folder,
					settings: request.review ? { ...settings, toolMode: 'read-only' } : settings,
				},
			})
		);
	}

	async send(chatId: string, id: string, text: string): Promise<CodingSessionSummary> {
		const entry = this.owned(chatId, id);
		if (entry.status === 'running')
			throw new Error('This harness cannot be steered. Stop the session first, then send.');
		return this.summary(
			await this.run(chatId, {
				task: entry.task,
				entry,
				request: { projectId: entry.projectId, sessionId: id, mode: 'agent', input: text },
			})
		);
	}

	async status(chatId: string, id: string, wait: boolean, signal?: AbortSignal) {
		const entry = this.owned(chatId, id);
		if (wait) await this.wait(entry, signal);
		return this.summary(entry);
	}

	async wait(entry: Pick<Live, 'turn'>, signal?: AbortSignal): Promise<void> {
		let timer: NodeJS.Timeout | undefined;
		let abort: (() => void) | undefined;
		await Promise.race([
			entry.turn,
			new Promise<void>((resolve) => {
				timer = setTimeout(resolve, MAX_WAIT_MS);
				abort = resolve;
				signal?.addEventListener('abort', abort, { once: true });
			}),
		]);
		clearTimeout(timer);
		if (abort) signal?.removeEventListener('abort', abort);
	}

	stop(chatId: string, id: string): CodingSessionSummary {
		const entry = this.owned(chatId, id);
		if (entry.status === 'running') this.coder.cancel(entry.runId, OWNER);
		return this.summary(entry, false);
	}

	list(chatId: string): CodingSessionSummary[] {
		return [...this.live.values()]
			.filter((entry) => entry.chatId === chatId)
			.map((entry) => this.summary(entry, false));
	}

	stopChat(chatId: string): void {
		for (const entry of this.live.values()) {
			if (entry.chatId !== chatId) continue;
			if (entry.status === 'running') this.coder.cancel(entry.runId, OWNER);
			this.live.delete(entry.id);
		}
	}

	private async run(
		chatId: string,
		{
			task,
			entry,
			request,
		}: {
			task: string;
			entry?: Live;
			request: Parameters<Coder['send']>[2];
		}
	): Promise<Live> {
		const runId = randomUUID();
		let current = entry;
		let started!: (live: Live) => void;
		const ready = new Promise<Live>((resolve) => (started = resolve));
		const emit = (event: CodingResponseEvent): void => {
			if (!current) {
				current = {
					id: event.sessionId,
					chatId,
					harness: request.settings?.runtime ?? '',
					folder: request.workingDirectory ?? '',
					task,
					projectId: event.projectId,
					runId,
					status: 'running',
					text: '',
					events: [],
					changedFiles: new Set(),
					declined: [],
					questions: [],
					turn: Promise.resolve(),
				};
				this.live.set(current.id, current);
			}
			if (event.type === 'status' && event.status === 'started') {
				Object.assign(current, { runId, status: 'running', text: '', error: undefined, projectId: event.projectId });
				current.declined = [];
				current.questions = [];
				started(current);
			}
			this.record(current, event);
		};
		const turn = this.coder.send(OWNER, runId, request, emit).then(
			() => {
				if (current?.runId === runId && current.status === 'running') current.status = 'idle';
			},
			(error: unknown) => {
				if (current?.runId !== runId) return;
				if (current.status === 'running') {
					current.status = 'failed';
					current.error = error instanceof Error ? error.message : 'Coding session failed.';
				}
			}
		);
		const live = await Promise.race([ready, turn.then(() => undefined)]);
		if (!live) {
			if (current) return current;
			await this.coder.send; // unreachable: send rejects before emitting only on validation errors
			throw new Error('Coding session could not start.');
		}
		live.turn = turn;
		return live;
	}

	private record(entry: Live, event: CodingResponseEvent): void {
		const note = (line: string): void => {
			entry.events.push(line);
			if (entry.events.length > MAX_EVENTS) entry.events.shift();
		};
		if (event.type === 'text-delta') entry.text = (entry.text + event.delta).slice(-MAX_TEXT);
		else if (event.type === 'command-start') note(`ran ${event.command}`);
		else if (event.type === 'tool-end' && event.paths?.length) {
			const files = event.paths.map((file) =>
				path.isAbsolute(file) ? path.relative(entry.folder, file) : file
			);
			for (const file of files) entry.changedFiles.add(file);
			note(`changed ${files.join(', ')}`);
		} else if (event.type === 'interaction') {
			// ponytail: every request is declined until approvals reach the user (roadmap 20.8)
			if (event.kind === 'input')
				entry.questions.push(...(event.questions ?? []).map((question) => question.question));
			else entry.declined.push(`${event.toolName}: ${describe(event.input)}`);
			this.coder.respond(event.runId, event.requestId, { approved: false }, OWNER);
		} else if (event.type === 'status' && event.status === 'cancelled') entry.status = 'cancelled';
		else if (event.type === 'error') {
			entry.status = 'failed';
			entry.error = event.message;
		}
	}

	private summary(entry: Live, drain = true): CodingSessionSummary {
		const events = [...entry.events];
		if (drain) entry.events = [];
		return {
			session: entry.id,
			status: entry.status,
			harness: entry.harness,
			folder: entry.folder,
			task: entry.task,
			text: entry.text,
			events,
			changedFiles: [...entry.changedFiles],
			declined: [...entry.declined],
			questions: [...entry.questions],
			...(entry.error ? { error: entry.error } : {}),
		};
	}

	private owned(chatId: string, id: string): Live {
		const entry = this.live.get(id);
		if (!entry || entry.chatId !== chatId) throw new Error(`Coding session '${id}' not found.`);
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
		if (typeof command === 'string') return command.slice(0, 200);
	}
	return JSON.stringify(input ?? {}).slice(0, 200);
}
