import type { AgentResponseEvent, AgentSessionSummary } from '../shared/agent_types';
import type { MemoryService } from '../shared/memory_types';
import type { Agent } from './agent/agent';
import type { Chats } from './agent/chats';
import { sessionWorkspace } from './agent/session/session_session_workspace';
import type { Config, RunSignal } from './agent/types';
import { forgetReports } from './bots/board/forget';
import type { BotHarness } from './bots/harness';
import { sessionBot } from './bots/session';
import { relist } from './relist';
import { forgetEvents } from './events/forget';
import { eraseTranscript } from './memory/erase';
import { currentWorkspace } from './workspaces/current';
import { withinWorkspace } from './workspaces/within';

// Every chat of the app. The main agent and the bots each have a harness of their own; a window or a setting reaches a chat
// through the one it belongs to, and a run through the one that has it.
export class EveryChat {
	private readonly both: readonly Chats[];

	constructor(
		private readonly agent: Agent,
		private readonly bots: BotHarness
	) {
		this.both = [agent, bots];
	}

	get config(): Config {
		return this.agent.config;
	}

	// The workspace's own memory; each bot has one of its own.
	get memory(): MemoryService | undefined {
		return this.agent.memory;
	}

	set onRun(heard: (signal: RunSignal) => void) {
		for (const chats of this.both) chats.onRun = heard;
	}

	set onActivity(heard: () => void) {
		for (const chats of this.both) chats.onActivity = heard;
	}

	of(sessionId: string): Chats {
		return sessionBot(currentWorkspace().sessions, sessionId) ? this.bots : this.agent;
	}

	// Work a chat waited for ended: the chat goes on with the report, or without one follows the turn its coding agent went on with.
	wake(sessionId: string, report: string | undefined, streamEvent: (event: AgentResponseEvent) => void): Promise<string> {
		return this.of(sessionId).send('', 'main', {
			type: 'default',
			sessionId,
			...(report === undefined ? { attach: true } : { internal: report }),
			streamEvent,
		});
	}

	run(runId: string): Chats | undefined {
		return this.both.find((chats) => chats.has(runId));
	}

	listSessions(): AgentSessionSummary[] {
		return [...this.agent.listSessions('all'), ...this.bots.listSessions()].sort((left, right) => right.createdAtMs - left.createdAtMs);
	}

	deleteSession(sessionId: string): Promise<void> {
		return withinWorkspace(sessionWorkspace(currentWorkspace().sessions, sessionId), () => {
			const bot = sessionBot(currentWorkspace().sessions, sessionId)?.id;
			const deleted = this.of(sessionId).deleteSession(sessionId);
			// After that: a bot's chat that waits for work it handed on still counts as open there, so its caller is told that nothing comes.
			this.bots.hush(sessionId);
			return deleted.then(() => this.forget(sessionId, bot)).then(relist);
		});
	}

	clearMessages(sessionId: string): Promise<void> {
		const bot = sessionBot(currentWorkspace().sessions, sessionId)?.id;
		return this.of(sessionId)
			.clearMessages(sessionId)
			.then(() => this.forget(sessionId, bot));
	}

	// What is kept of a chat elsewhere than in its own folder.
	private forget(sessionId: string, bot?: string): void {
		eraseTranscript(currentWorkspace(), sessionId, bot);
		forgetReports(sessionId);
		forgetEvents(sessionId);
	}

	listActivity(): Record<string, { running: number; waiting: number }> {
		const activity = this.agent.listActivity();
		for (const [workspace, { running, waiting }] of Object.entries(this.bots.listActivity())) {
			const entry = (activity[workspace] ??= { running: 0, waiting: 0 });
			entry.running += running;
			entry.waiting += waiting;
		}
		return activity;
	}

	runsIn(windowId: number): boolean {
		return this.both.some((chats) => chats.runsIn(windowId));
	}

	cancelWindow(windowId: number): void {
		for (const chats of this.both) chats.cancelWindow(windowId);
	}
}
