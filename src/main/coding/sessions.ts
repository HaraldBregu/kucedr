import { randomUUID } from 'node:crypto';
import {
	mkdirSync,
	existsSync,
	readFileSync,
	writeFileSync,
	renameSync,
	readdirSync,
	unlinkSync,
	appendFileSync,
} from 'node:fs';
import path from 'node:path';
import type {
	CodingResponseEvent,
	CodingSessionSummary,
	CodingSettings,
	CodingSessionSnapshot,
} from '../../shared/coding_types';
import { isCodingSettings } from '../../shared/coding_types';
import { VaultError } from '../vault/error';
import { readSealed } from '../vault/read';
import { seal } from '../vault/seal';
import { sealLine } from '../vault/seal_line';
import { unsealLine } from '../vault/unseal_line';
import { codingSessionsLocation } from './location';
import { transcript, type JournalEvent } from './transcript';

export interface CoderSession extends CodingSessionSummary {
	readonly runtime: CodingSettings['runtime'];
	readonly workingDirectory: string;
	readonly settings: CodingSettings;
	readonly nativeSessionId?: string;
}

export class CoderSessions {
	private readonly folders = new Map<string, string>();
	constructor(
		private readonly directory = path.join(codingSessionsLocation(), 'records'),
		private readonly workspacesDirectory = path.resolve(directory, '..', '..', 'workspaces')
	) {
		mkdirSync(directory, { recursive: true });
	}
	list(projectId: string): CoderSession[] {
		const workspace = this.workspaceSessions(projectId);
		const names = new Set([
			...readdirSync(this.directory),
			...(existsSync(workspace) ? readdirSync(workspace) : []),
		]);
		return [...names]
			.filter((name) => name.endsWith('.json'))
			.map((name) => this.read(name.slice(0, -5)))
			.filter((s): s is CoderSession => Boolean(s && s.projectId === projectId))
			.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
	}
	read(id: string): CoderSession | undefined {
		const file = this.file(id, '.json');
		if (!existsSync(file)) return undefined;
		let session: CoderSession;
		try {
			session = JSON.parse(readSealed(file)) as CoderSession;
		} catch (error) {
			if (!(error instanceof SyntaxError) && !(error instanceof VaultError && error.damaged)) throw error;
			console.warn('[coding]', 'A damaged session record was left out.', error);
			return undefined;
		}
		return isCodingSettings(session.settings) && session.runtime === session.settings.runtime
			? session
			: undefined;
	}
	create(
		projectId: string,
		cwd: string,
		settings: CodingSettings,
		input: string,
		id: string = randomUUID(),
		nativeSessionId?: string
	): CoderSession {
		const timestamp = new Date().toISOString();
		const session: CoderSession = {
			id,
			projectId,
			title: input.slice(0, 80) || 'New session',
			runtime: settings.runtime,
			workingDirectory: cwd,
			settings: { ...settings, workingDirectory: cwd },
			nativeSessionId,
			createdAt: timestamp,
			updatedAt: timestamp,
			messageCount: 0,
		};
		this.save(session);
		return session;
	}
	save(session: CoderSession): void {
		const existing = this.file(session.id, '.json');
		const directory = this.workspaceSessions(session.projectId);
		mkdirSync(directory, { recursive: true });
		const file = existsSync(existing) ? existing : path.join(directory, session.id + '.json');
		writeFileSync(file + '.tmp', seal(JSON.stringify(session)), { mode: 0o600 });
		renameSync(file + '.tmp', file);
	}
	// Starts a line of its own, so one that was cut off before it does not take it along.
	append(id: string, event: JournalEvent['event']): void {
		appendFileSync(
			this.file(id, '.jsonl'),
			'\n' + sealLine(JSON.stringify({ event, timestamp: new Date().toISOString() })) + '\n',
			{ mode: 0o600 }
		);
	}
	// What a run has told so far but for what it asked, for one that ran on while the app was closed.
	events(id: string, runId: string): CodingResponseEvent[] {
		return this.journal(id).flatMap(({ event }) =>
			event.type === 'seed' || event.type === 'prompt' || event.type === 'status' || event.type.startsWith('interaction') || event.runId !== runId ? [] : [event]
		);
	}
	private journal(id: string): JournalEvent[] {
		const file = this.file(id, '.jsonl');
		const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n') : [];
		const entries: JournalEvent[] = [];
		let unread: unknown;
		for (let i = 0; i < lines.length; i++) {
			if (!lines[i]) continue;
			try {
				entries.push(JSON.parse(unsealLine(lines[i])) as JournalEvent);
			} catch (error) {
				if (i < lines.length - 1) unread ??= error;
			}
		}
		if (unread && !entries.length) throw unread;
		return entries;
	}
	snapshot(session: CoderSession): CodingSessionSnapshot {
		const blocks = transcript(this.journal(session.id));
		return {
			session: { ...session, messageCount: blocks.filter((b) => b.type === 'message').length },
			blocks,
		};
	}
	delete(id: string): boolean {
		if (!existsSync(this.file(id, '.json'))) return false;
		const files = ['.json', '.jsonl'].map((extension) => this.file(id, extension));
		for (const file of files) {
			if (existsSync(file)) unlinkSync(file);
		}
		return true;
	}
	private workspaceSessions(projectId: string): string {
		if (!/^[a-zA-Z0-9_-]{1,160}$/.test(projectId)) throw new Error('Invalid Coder project id.');
		return path.join(this.workspacesDirectory, projectId, 'sessions');
	}
	private file(id: string, extension: string): string {
		if (!/^[a-zA-Z0-9_-]{1,160}$/.test(id)) throw new Error('Invalid Coder session id.');
		const known = this.folders.get(id);
		if (known && existsSync(path.join(known, id + '.json'))) return path.join(known, id + extension);
		this.folders.delete(id);
		if (existsSync(this.workspacesDirectory)) {
			for (const entry of readdirSync(this.workspacesDirectory, { withFileTypes: true })) {
				if (!entry.isDirectory()) continue;
				const directory = this.workspaceSessions(entry.name);
				if (!existsSync(path.join(directory, id + '.json'))) continue;
				this.folders.set(id, directory);
				return path.join(directory, id + extension);
			}
		}
		return path.join(this.directory, id + extension);
	}
}
