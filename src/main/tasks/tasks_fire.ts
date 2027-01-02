import { randomUUID } from 'node:crypto';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { emit } from '../events/emit';
import { charge } from './tasks_charge';
import { exists } from './tasks_exists';
import { held } from './tasks_held';
import { full } from './tasks_full';
import { MAX_TRIGGER_PATHS } from './tasks_limits';
import { propose } from './tasks_propose';
import { requireSchedule } from './tasks_require_schedule';
import { chains, coded, ended as endedAt, runner, running, waiting } from './tasks_module_state';
import { settleQueue } from './tasks_settle_queue';
import { strike } from './tasks_strike';
import { unscheduleJob } from './tasks_unschedule_job';
import { update } from './tasks_update';
import { withBody } from './tasks_with_body';
import { withDetail } from './tasks_with_detail';
import { withItem } from './tasks_with_item';
import { withPaths } from './tasks_with_paths';
import type { TaskRunResult, TaskTrigger } from './tasks_types';

export type TaskFired = 'started' | 'missing' | 'unavailable' | 'running' | 'capacity' | 'held' | 'empty' | 'disabled';

export function fire(
	scheduleId: string,
	by: TaskTrigger = 'schedule',
	changed?: string[],
	body?: string,
	detail?: string,
	chain: readonly string[] = []
): TaskFired {
	if (!exists(scheduleId)) {
		console.warn('[Task]', `Orphaned tasks job removed: schedule ${scheduleId} no longer exists.`);
		unscheduleJob(scheduleId);
		return 'missing';
	}
	const schedule = requireSchedule(scheduleId);
	const run = runner;
	if (schedule.disabled) {
		console.warn('[Task]', `Schedule ${scheduleId} skipped: it is switched off.`);
		return 'disabled';
	} else if (!run) {
		console.warn('[Task]', `Schedule ${scheduleId} skipped: no agent runner registered.`);
		return 'unavailable';
	} else if (running.has(scheduleId)) {
		console.warn('[Task]', `Schedule ${scheduleId} skipped: previous run still in progress.`);
		return 'running';
	} else if (full(schedule)) {
		// The sender of a web request is told to try again, and a watched page is read again: those two would run twice.
		const waits = by !== 'manual' && by !== 'webhook' && by !== 'page';
		if (waits) {
			const before = waiting.get(scheduleId);
			const names = new Set([...(before?.changed ?? []), ...(changed ?? [])]);
			waiting.set(scheduleId, {
				...before,
				by,
				...(names.size > 0 ? { changed: [...names].slice(0, MAX_TRIGGER_PATHS) } : {}),
				...(detail === undefined ? {} : { detail, chain }),
			});
		}
		console.warn(
			'[Task]',
			`Schedule ${scheduleId} ${waits ? 'waits' : 'skipped'}: ${running.size} tasks already running.`
		);
		return 'capacity';
	} else if (held(schedule)) {
		console.warn('[Task]', `Schedule ${scheduleId} skipped: held by its monthly cost ceiling.`);
		return 'held';
	} else if (schedule.queue && schedule.queue.items.length === 0) {
		console.warn('[Task]', `Schedule ${scheduleId} skipped: its queue is empty.`);
		return 'empty';
	} else if (waiting.has(scheduleId)) {
		// A task moved to the other kind of place starts while a run of it still waits: one run does both.
		const owed = waiting.get(scheduleId);
		waiting.delete(scheduleId);
		const names = owed?.changed && [...new Set([...owed.changed, ...(changed ?? [])])].slice(0, MAX_TRIGGER_PATHS);
		return detail === undefined
			? fire(scheduleId, by, names ?? changed, body, owed?.detail, owed?.chain)
			: fire(scheduleId, by, names ?? changed, body, detail, chain);
	} else {
		const controller = new AbortController();
		running.set(scheduleId, controller);
		if (schedule.harness) coded.add(scheduleId);
		const led = [...chain, scheduleId];
		chains.set(scheduleId, led);
		const startedAt = Date.now();
		let failed = false;
		let ended: TaskRunResult = {};
		emit('task.started', `task/${scheduleId}`, {
			workspaceId: schedule.workspaceId ?? DEFAULT_WORKSPACE,
			...(schedule.originChatId ? { originChatId: schedule.originChatId } : {}),
			chain: led,
		});
		const before = schedule.sessionIds.at(-1);
		const item = schedule.queue?.items[0];
		const proposalId = schedule.propose ? randomUUID() : undefined;
		const settle = (result: TaskRunResult): void => {
			ended = result;
			const { cancelled, error, stopped, usage, proposal } = result;
			if (!exists(scheduleId)) return;
			const current = requireSchedule(scheduleId);
			// A schedule never runs twice at once, so a new last chat belongs to this run.
			const sessionId = current.sessionIds.at(-1);
			const at = new Date().toISOString();
			const queue =
				item && current.queue && !cancelled ? settleQueue(current.queue, item.id, error) : undefined;
			const retried = Boolean(error) && queue?.items.some((left) => left.id === item?.id);
			const failures = retried ? (current.failures ?? 0) : strike(current.failures, Boolean(error));
			const raised =
				stopped === 'month' && current.ceilings?.monthMicros !== schedule.ceilings?.monthMicros;
			update(scheduleId, {
				lastRun: { at, ...(error ? { error } : {}) },
				runs: [
					{
						at,
						...(sessionId && sessionId !== before ? { sessionId } : {}),
						...(error ? { error } : {}),
						trigger: by,
						durationMs: Date.now() - startedAt,
						...(usage ? { usage } : {}),
						...(stopped && !raised ? { stopped } : {}),
						...(cancelled ? { cancelled } : {}),
						...(proposal ? { proposal } : {}),
						read: false,
					},
					...(current.runs ?? []),
				].slice(0, 20),
				spend: charge(current, usage),
				...(cancelled ? {} : { failures }),
				...(queue ? { queue } : {}),
			});
		};
		void Promise.resolve()
			.then(() => {
				update(scheduleId, { lastRun: { at: new Date().toISOString() } });
				const target = withDetail(withBody(withPaths(withItem(schedule, item?.text), changed), body), detail);
				return proposalId
					? propose(run, target, controller.signal, proposalId)
					: run(target, controller.signal);
			})
			.then(
				(result) => {
					failed = Boolean(result.error);
					settle(result);
				},
				(error) => {
					failed = true;
					console.error('[Task]', `Schedule ${scheduleId} agent run failed.`, error);
					settle({ error: error instanceof Error ? error.message : String(error) });
				}
			)
			.finally(() => {
				running.delete(scheduleId);
				coded.delete(scheduleId);
				chains.delete(scheduleId);
				endedAt.set(scheduleId, Date.now());
				emit(ended.cancelled ? 'task.stopped' : failed ? 'task.failed' : 'task.finished', `task/${scheduleId}`, {
					durationMs: Date.now() - startedAt,
					chain: led,
					...(schedule.originChatId
						? {
								originChatId: schedule.originChatId,
								workspaceId: schedule.workspaceId ?? DEFAULT_WORKSPACE,
								name: schedule.name,
								...(ended.error ? { error: ended.error } : {}),
								...(ended.report ? { report: ended.report } : {}),
							}
						: {}),
				});
				for (const [id, next] of waiting) {
					if (running.has(id) || (exists(id) && full(requireSchedule(id)))) continue;
					waiting.delete(id);
					fire(id, next.by, next.changed, undefined, next.detail, next.chain);
				}
			})
			.catch((error) => console.error('[Task]', `The run of schedule ${scheduleId} could not be recorded.`, error));
	}
	return 'started';
}
