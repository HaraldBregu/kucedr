import { typedInvokeUnwrap } from '../shared/ipc_types';
import { DriveChannels } from '../shared/ipc_channels_definitions';
import type { DriveApi } from '../shared/api_types';
import { DRIVE_MCP_ID, DRIVE_MCP_URL } from '../shared/drive_types';
import { mcp } from './mcp';

export const drive: DriveApi = {
	status: () => typedInvokeUnwrap(DriveChannels.status),
	connect: async () => {
		const servers = await mcp.list();
		if (!servers[DRIVE_MCP_ID]) {
			await mcp.upsert(DRIVE_MCP_ID, {
				type: 'http',
				name: 'Google Drive',
				url: DRIVE_MCP_URL,
				enabled: true,
			});
		}
		await mcp.oauthStart(DRIVE_MCP_ID);
	},
	list: (query, meetOnly) => typedInvokeUnwrap(DriveChannels.list, query, meetOnly),
	read: (id) => typedInvokeUnwrap(DriveChannels.read, id),
	create: (input) => typedInvokeUnwrap(DriveChannels.create, input),
	update: (id, input) => typedInvokeUnwrap(DriveChannels.update, id, input),
	trash: (id) => typedInvokeUnwrap(DriveChannels.trash, id),
	download: (id) => typedInvokeUnwrap(DriveChannels.download, id),
	chooseFolder: () => typedInvokeUnwrap(DriveChannels.chooseFolder),
	sync: (folderPath) => typedInvokeUnwrap(DriveChannels.sync, folderPath),
};
