import { typedInvokeUnwrap } from '../shared/ipc_types';
import { TaskChannels } from '../shared/ipc_channels_definitions';
import type { TaskApi } from './index.d';

export const tasks: TaskApi = {
	list: () => {
		return typedInvokeUnwrap(TaskChannels.list);
	},
	status: () => {
		return typedInvokeUnwrap(TaskChannels.status);
	},
	create: (request) => {
		return typedInvokeUnwrap(TaskChannels.create, request);
	},
	update: (scheduleId, request) => {
		return typedInvokeUnwrap(TaskChannels.update, scheduleId, request);
	},
	history: (scheduleId: string) => {
		return typedInvokeUnwrap(TaskChannels.history, scheduleId);
	},
	inbox: () => {
		return typedInvokeUnwrap(TaskChannels.inbox);
	},
	markRead: (scheduleId: string, at?: string) => {
		return typedInvokeUnwrap(TaskChannels.markRead, scheduleId, at);
	},
	acceptProposal: (scheduleId: string, proposalId: string, reviewed: string) => {
		return typedInvokeUnwrap(TaskChannels.acceptProposal, scheduleId, proposalId, reviewed);
	},
	discardProposal: (scheduleId: string, proposalId: string) => {
		return typedInvokeUnwrap(TaskChannels.discardProposal, scheduleId, proposalId);
	},
	inspectProposal: (scheduleId: string, proposalId: string, file: string) => {
		return typedInvokeUnwrap(TaskChannels.inspectProposal, scheduleId, proposalId, file);
	},
	runNow: (scheduleId: string) => {
		return typedInvokeUnwrap(TaskChannels.runNow, scheduleId);
	},
	isRunning: (scheduleId: string) => {
		return typedInvokeUnwrap(TaskChannels.isRunning, scheduleId);
	},
	stop: (scheduleId: string) => {
		return typedInvokeUnwrap(TaskChannels.stop, scheduleId);
	},
	delete: (scheduleId: string) => {
		return typedInvokeUnwrap(TaskChannels.delete, scheduleId);
	},
	approve: (scheduleId: string, seen: string) => {
		return typedInvokeUnwrap(TaskChannels.approve, scheduleId, seen);
	},
	getRuntime: () => {
		return typedInvokeUnwrap(TaskChannels.getRuntime);
	},
	setRuntime: (providerId: string, modelId: string, options?: Record<string, unknown>) => {
		return typedInvokeUnwrap(TaskChannels.setRuntime, providerId, modelId, options);
	},
	webhookGenerate: (scheduleId: string) => {
		return typedInvokeUnwrap(TaskChannels.webhookGenerate, scheduleId);
	},
	webhookRemove: (scheduleId: string) => {
		return typedInvokeUnwrap(TaskChannels.webhookRemove, scheduleId);
	},
	webhookPort: () => {
		return typedInvokeUnwrap(TaskChannels.webhookPort);
	},
	webhookRead: (scheduleId: string) => {
		return typedInvokeUnwrap(TaskChannels.webhookRead, scheduleId);
	},
};
