import type { BotsApi } from '../shared/bot';
import { BotChannels } from '../shared/ipc_channels_definitions';
import { typedInvokeUnwrap } from '../shared/ipc_types';

export const bots: BotsApi = {
	list: () => typedInvokeUnwrap(BotChannels.list),
	all: () => typedInvokeUnwrap(BotChannels.all),
	create: (input) => typedInvokeUnwrap(BotChannels.create, input),
	update: (id, input) => typedInvokeUnwrap(BotChannels.update, id, input),
	remove: (id) => typedInvokeUnwrap(BotChannels.remove, id),
	move: (id, workspace) => typedInvokeUnwrap(BotChannels.move, id, workspace),
	copy: (id, workspace) => typedInvokeUnwrap(BotChannels.copy, id, workspace),
	start: (id, sessionId) => typedInvokeUnwrap(BotChannels.start, id, sessionId),
	sessions: (id) => typedInvokeUnwrap(BotChannels.sessions, id),
	run: (id, task) => typedInvokeUnwrap(BotChannels.run, id, task),
	hook: (id, task) => typedInvokeUnwrap(BotChannels.hook, id, task),
	folder: () => typedInvokeUnwrap(BotChannels.folder),
	memory: (id) => typedInvokeUnwrap(BotChannels.memory, id),
	updateMemory: (id, fact, text) => typedInvokeUnwrap(BotChannels.updateMemory, id, fact, text),
	forgetMemory: (id, fact) => typedInvokeUnwrap(BotChannels.forgetMemory, id, fact),
	openMemory: (id) => typedInvokeUnwrap(BotChannels.openMemory, id),
};
