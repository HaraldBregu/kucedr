import type { BotsApi } from '../shared/bot';
import { BotChannels } from '../shared/ipc_channels_definitions';
import { typedInvokeUnwrap } from '../shared/ipc_types';

export const bots: BotsApi = {
	list: () => typedInvokeUnwrap(BotChannels.list),
	all: () => typedInvokeUnwrap(BotChannels.all),
	create: (input, workspace) => typedInvokeUnwrap(BotChannels.create, input, workspace),
	update: (id, input, change) => typedInvokeUnwrap(BotChannels.update, id, input, change),
	remove: (id) => typedInvokeUnwrap(BotChannels.remove, id),
	move: (id, workspace) => typedInvokeUnwrap(BotChannels.move, id, workspace),
	copy: (id, workspace) => typedInvokeUnwrap(BotChannels.copy, id, workspace),
	start: (id, sessionId, program) => typedInvokeUnwrap(BotChannels.start, id, sessionId, program),
	sessions: (id) => typedInvokeUnwrap(BotChannels.sessions, id),
	run: (id, task) => typedInvokeUnwrap(BotChannels.run, id, task),
	pause: (id, paused, target) => typedInvokeUnwrap(BotChannels.pause, id, paused, target),
	hook: (id, task) => typedInvokeUnwrap(BotChannels.hook, id, task),
	folder: (root) => typedInvokeUnwrap(BotChannels.folder, root),
	directory: (root) => typedInvokeUnwrap(BotChannels.directory, root),
	openMemory: (id) => typedInvokeUnwrap(BotChannels.openMemory, id),
	memories: (id) => typedInvokeUnwrap(BotChannels.memories, id),
	forget: (id, match) => typedInvokeUnwrap(BotChannels.forget, id, match),
	board: () => typedInvokeUnwrap(BotChannels.board),
	unpost: (id) => typedInvokeUnwrap(BotChannels.unpost, id),
};
