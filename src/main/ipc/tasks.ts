import type { EventBus } from '../event_bus';
import type { Agent } from '../agent/agent';
import type { AppRegistry } from '../apps/app_registry';
import type { WindowContextManager } from '../window_context';
import { MODEL_REASONING_EFFORTS, type ModelReasoningEffort } from '../../shared/agent_types';
import type { ChatHarness } from '../../shared/coding_types';
import { chatHarness } from '../../shared/harness';
import { TaskChannels } from '../../shared/ipc_channels_definitions';
import {
	acceptProposal,
	approveSchedule,
	createSchedule,
	deleteSchedule,
	discardProposal,
	generateHook,
	getSchedule,
	getRuntime,
	hookPort,
	readHook,
	inbox,
	inspectProposal,
	listSchedules,
	listStatus,
	markRead,
	removeHook,
	runScheduleNow,
	setRuntime,
	stopRun,
	updateSchedule,
	type TaskFileTrigger,
	type TaskModel,
	type TaskQueueRequest,
	type TaskScheduleCreateRequest,
	type TaskTriggers,
} from '../tasks';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';

export interface TaskIpcDependencies {
	windows: WindowContextManager;
	apps: AppRegistry;
	agent: Agent;
}

export class TaskIpc implements IpcModule<TaskIpcDependencies> {
	readonly name = 'tasks';

	register({ windows, apps, agent }: TaskIpcDependencies, _eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		const parseRequest = (
			request: unknown
		): Omit<TaskScheduleCreateRequest, 'model' | 'harness' | 'queue' | 'fileTrigger' | 'toolsAllow' | 'trigger' | 'effort' | 'folder' | 'disabled'> & {
			disabled?: boolean;
			toolsAllow?: string[];
			folder?: string | null;
			model?: TaskModel | null;
			harness?: ChatHarness | null;
			queue?: TaskQueueRequest | null;
			fileTrigger?: TaskFileTrigger | null;
			trigger?: TaskTriggers;
			effort?: ModelReasoningEffort | null;
		} => {
			const {
				name,
				description,
				cronExpression,
				prompt,
				toolsAllow,
				skills,
				mcp,
				folder,
				catchUp,
				disabled,
				ceilings,
				model,
				harness,
				queue,
				propose,
				fileTrigger,
				trigger,
				effort,
			} = (request ?? {}) as Record<string, unknown>;
			if (
				(trigger !== undefined &&
					trigger !== null &&
					[trigger].flat().some((item: unknown) => typeof item !== 'object' || item === null || typeof (item as { kind?: unknown }).kind !== 'string')) ||
				(effort !== undefined && effort !== null && !MODEL_REASONING_EFFORTS.includes(effort as ModelReasoningEffort)) ||
				(propose !== undefined && typeof propose !== 'boolean') ||
				(fileTrigger !== undefined &&
					fileTrigger !== null &&
					(typeof fileTrigger !== 'object' ||
						typeof (fileTrigger as TaskFileTrigger).folder !== 'string')) ||
				(queue !== undefined && queue !== null && typeof queue !== 'object') ||
				(catchUp !== undefined && typeof catchUp !== 'boolean') ||
				(disabled !== undefined && typeof disabled !== 'boolean') ||
				(ceilings !== undefined && (ceilings === null || typeof ceilings !== 'object')) ||
				(model !== undefined &&
					model !== null &&
					(typeof model !== 'object' ||
						typeof (model as TaskModel).providerId !== 'string' ||
						typeof (model as TaskModel).modelId !== 'string')) ||
				typeof name !== 'string' ||
				!name.trim() ||
				typeof prompt !== 'string' ||
				!prompt.trim() ||
				(description !== undefined && typeof description !== 'string') ||
				(cronExpression !== undefined && typeof cronExpression !== 'string') ||
				[toolsAllow, skills, mcp].some(
					(names) => names !== undefined && (!Array.isArray(names) || names.some((name) => typeof name !== 'string'))
				) ||
				(folder !== undefined && folder !== null && typeof folder !== 'string')
			)
				throw new Error('Invalid task.');
			return {
				name,
				description,
				cronExpression,
				prompt,
				toolsAllow: toolsAllow as string[] | undefined,
				...(skills === undefined ? {} : { skills: skills as string[] }),
				...(mcp === undefined ? {} : { mcp: mcp as string[] }),
				...(folder === undefined ? {} : { folder: folder as string | null }),
				...(catchUp === undefined ? {} : { catchUp: catchUp as boolean }),
				...(disabled === undefined ? {} : { disabled: disabled as boolean }),
				...(propose === undefined ? {} : { propose: propose as boolean }),
				...(queue === undefined ? {} : { queue: queue as TaskQueueRequest | null }),
				...(ceilings === undefined ? {} : { ceilings }),
				...(fileTrigger === undefined
					? {}
					: { fileTrigger: fileTrigger as TaskFileTrigger | null }),
				...(model === undefined ? {} : { model: model as TaskModel | null }),
				...(harness === undefined ? {} : { harness: harness === null ? null : (chatHarness(harness) ?? null) }),
				...(trigger === undefined ? {} : { trigger: trigger as TaskTriggers }),
				...(effort === undefined ? {} : { effort: effort as ModelReasoningEffort | null }),
			};
		};
		registerQueryWithEvent(TaskChannels.list, (event) => {
			trusted.assert(event);
			return listSchedules();
		});
		registerQueryWithEvent(TaskChannels.status, (event) => {
			trusted.assert(event);
			return listStatus();
		});
		registerCommandWithEvent(TaskChannels.create, (event, request: unknown) => {
			trusted.assert(event);
			const parsed = parseRequest(request);
			if (!parsed.toolsAllow) throw new Error('Invalid task.');
			return createSchedule({
				...parsed,
				model: parsed.model ?? undefined,
				harness: parsed.harness ?? undefined,
				queue: parsed.queue ?? undefined,
				folder: parsed.folder ?? undefined,
				fileTrigger: parsed.fileTrigger ?? undefined,
				effort: parsed.effort ?? undefined,
				disabled: parsed.disabled || undefined,
			});
		});
		registerCommandWithEvent(TaskChannels.update, (event, scheduleId: string, request: unknown) => {
			trusted.assert(event);
			if (typeof scheduleId !== 'string') throw new Error('Invalid task schedule id.');
			const { name, prompt } = getSchedule(scheduleId);
			return updateSchedule(scheduleId, parseRequest({ name, prompt, ...(request as object) }));
		});
		registerQueryWithEvent(TaskChannels.history, (event, scheduleId: string) => {
			trusted.assert(event);
			if (typeof scheduleId !== 'string') throw new Error('Invalid task schedule id.');
			const schedule = getSchedule(scheduleId);
			const sessionIds = new Set(schedule.sessionIds);
			return agent.listSessions('task').filter((session) => sessionIds.has(session.id));
		});
		registerQueryWithEvent(TaskChannels.inbox, (event) => {
			trusted.assert(event);
			return inbox();
		});
		registerCommandWithEvent(TaskChannels.markRead, (event, scheduleId: string, at?: string) => {
			trusted.assert(event);
			if (typeof scheduleId !== 'string' || (at !== undefined && typeof at !== 'string'))
				throw new Error('Invalid task run.');
			return markRead(scheduleId, at);
		});
		registerCommandWithEvent(
			TaskChannels.acceptProposal,
			(event, scheduleId: string, proposalId: string, reviewed: string) => {
				trusted.assert(event);
				if (
					typeof scheduleId !== 'string' ||
					typeof proposalId !== 'string' ||
					typeof reviewed !== 'string'
				)
					throw new Error('Invalid task proposal.');
				return acceptProposal(scheduleId, proposalId, reviewed);
			}
		);
		registerCommandWithEvent(
			TaskChannels.discardProposal,
			(event, scheduleId: string, proposalId: string) => {
				trusted.assert(event);
				if (typeof scheduleId !== 'string' || typeof proposalId !== 'string')
					throw new Error('Invalid task proposal.');
				return discardProposal(scheduleId, proposalId);
			}
		);
		registerQueryWithEvent(
			TaskChannels.inspectProposal,
			(event, scheduleId: string, proposalId: string, file: string) => {
				trusted.assert(event);
				if (
					typeof scheduleId !== 'string' ||
					typeof proposalId !== 'string' ||
					typeof file !== 'string'
				)
					throw new Error('Invalid task proposal.');
				return inspectProposal(scheduleId, proposalId, file);
			}
		);
		registerCommandWithEvent(TaskChannels.runNow, (event, scheduleId: string) => {
			trusted.assert(event);
			if (typeof scheduleId !== 'string') throw new Error('Invalid task schedule id.');
			return runScheduleNow(scheduleId);
		});
		registerCommandWithEvent(TaskChannels.stop, (event, scheduleId: string) => {
			trusted.assert(event);
			if (typeof scheduleId !== 'string') throw new Error('Invalid task schedule id.');
			return stopRun(getSchedule(scheduleId).id);
		});
		registerCommandWithEvent(TaskChannels.delete, (event, scheduleId: string) => {
			trusted.assert(event);
			if (typeof scheduleId !== 'string') throw new Error('Invalid task schedule id.');
			return deleteSchedule(scheduleId);
		});
		registerCommandWithEvent(TaskChannels.approve, (event, scheduleId: string, seen: string) => {
			trusted.assert(event);
			if (typeof scheduleId !== 'string' || typeof seen !== 'string') throw new Error('Invalid task schedule id.');
			return approveSchedule(scheduleId, seen);
		});
		registerQueryWithEvent(TaskChannels.getRuntime, (event) => {
			trusted.assert(event);
			return getRuntime();
		});
		registerCommandWithEvent(
			TaskChannels.setRuntime,
			(event, providerId: string, modelId: string, options: Record<string, unknown> = {}) => {
				trusted.assert(event);
				if (!options || typeof options !== 'object' || Array.isArray(options)) {
					throw new Error('Invalid task model options.');
				}
				return setRuntime(providerId, modelId, options);
			}
		);
		registerCommandWithEvent(TaskChannels.webhookGenerate, (event, scheduleId: string) => {
			trusted.assert(event);
			if (typeof scheduleId !== 'string') throw new Error('Invalid task schedule id.');
			return generateHook(scheduleId);
		});
		registerCommandWithEvent(TaskChannels.webhookRemove, (event, scheduleId: string) => {
			trusted.assert(event);
			if (typeof scheduleId !== 'string') throw new Error('Invalid task schedule id.');
			return removeHook(scheduleId);
		});
		registerQueryWithEvent(TaskChannels.webhookRead, (event, scheduleId: string) => {
			trusted.assert(event);
			if (typeof scheduleId !== 'string') throw new Error('Invalid task schedule id.');
			return readHook(scheduleId);
		});
		registerQueryWithEvent(TaskChannels.webhookPort, (event) => {
			trusted.assert(event);
			return hookPort();
		});
	}
}
