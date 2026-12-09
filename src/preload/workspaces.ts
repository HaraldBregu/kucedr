import { WorkspacesChannels } from '../shared/ipc_channels_definitions';
import { typedInvokeUnwrap, typedOn } from '../shared/ipc_types';
import type { WorkspacesApi } from '../shared/workspaces_types';

export const workspaces: WorkspacesApi = {
	list: () => typedInvokeUnwrap(WorkspacesChannels.list),
	select: (id) => typedInvokeUnwrap(WorkspacesChannels.select, id),
	create: () => typedInvokeUnwrap(WorkspacesChannels.create),
	rename: (id, name) => typedInvokeUnwrap(WorkspacesChannels.rename, id, name),
	locate: (id) => typedInvokeUnwrap(WorkspacesChannels.locate, id),
	openWindow: (id) => typedInvokeUnwrap(WorkspacesChannels.openWindow, id),
	pickImage: (id) => typedInvokeUnwrap(WorkspacesChannels.pickImage, id),
	removeImage: (id) => typedInvokeUnwrap(WorkspacesChannels.removeImage, id),
	setPreset: (id, preset) => typedInvokeUnwrap(WorkspacesChannels.setPreset, id, preset),
	setRoute: (id, route) => typedInvokeUnwrap(WorkspacesChannels.setRoute, id, route),
	setSealed: (id, sealed) => typedInvokeUnwrap(WorkspacesChannels.setSealed, id, sealed),
	specialists: (id) => typedInvokeUnwrap(WorkspacesChannels.specialists, id),
	setSpecialist: (id, name, hash) => typedInvokeUnwrap(WorkspacesChannels.setSpecialist, id, name, hash),
	caseInfo: (id) => typedInvokeUnwrap(WorkspacesChannels.caseInfo, id),
	caseOpen: (id, file) => typedInvokeUnwrap(WorkspacesChannels.caseOpen, id, file),
	caseExport: (id) => typedInvokeUnwrap(WorkspacesChannels.caseExport, id),
	caseCheck: () => typedInvokeUnwrap(WorkspacesChannels.caseCheck),
	caseTimestampService: (id) => typedInvokeUnwrap(WorkspacesChannels.caseTimestampService, id),
	caseTimestampServiceSet: (id, url) => typedInvokeUnwrap(WorkspacesChannels.caseTimestampServiceSet, id, url),
	caseTimestamp: (id) => typedInvokeUnwrap(WorkspacesChannels.caseTimestamp, id),
	caseServices: (id) => typedInvokeUnwrap(WorkspacesChannels.caseServices, id),
	caseServiceSet: (id, kind, service, key) => typedInvokeUnwrap(WorkspacesChannels.caseServiceSet, id, kind, service, key),
	contents: (id) => typedInvokeUnwrap(WorkspacesChannels.contents, id),
	reveal: (id) => typedInvokeUnwrap(WorkspacesChannels.reveal, id),
	remove: (id, deleteChats) => typedInvokeUnwrap(WorkspacesChannels.remove, id, deleteChats),
	onChanged: (callback) => typedOn(WorkspacesChannels.changed, callback),
};
