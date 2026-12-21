import { dialog } from 'electron';
import { join } from 'node:path';
import type { EventBus } from '../event_bus';
import { DRIVE_MCP_ID, DRIVE_PLUGIN_ID } from '../../shared/drive_types';
import type { AppRegistry } from '../apps/app_registry';
import type { WindowContextManager } from '../window_context';
import type { IpcModule } from './core/module';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import { TrustedRenderer } from './core/trusted';
import { DriveChannels } from '../../shared/ipc_channels_definitions';
import { getMcpOauth } from '../mcp';
import { DriveClient } from '../drive/client';
import { pluginSettings } from '../plugins/plugins_settings';

export class DriveIpc implements IpcModule<{ windows: WindowContextManager; apps: AppRegistry }> {
	readonly name = 'drive';
	private selectedFolder?: string;

	register({ windows, apps }: { windows: WindowContextManager; apps: AppRegistry }, _eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		const drive = new DriveClient();
		registerQueryWithEvent(DriveChannels.status, (event) => {
			trusted.assert(event);
			const state = getMcpOauth(DRIVE_MCP_ID);
			return Boolean(state.tokens?.access_token && state.tokensClientId === pluginSettings(DRIVE_PLUGIN_ID).client_id);
		});
		registerQueryWithEvent(DriveChannels.list, (event, query, meetOnly) => {
			trusted.assert(event);
			return drive.list(query, meetOnly);
		});
		registerQueryWithEvent(DriveChannels.read, (event, id) => {
			trusted.assert(event);
			return drive.read(id);
		});
		registerCommandWithEvent(DriveChannels.create, (event, input) => {
			trusted.assert(event);
			return drive.create(input);
		});
		registerCommandWithEvent(DriveChannels.update, (event, id, input) => {
			trusted.assert(event);
			return drive.update(id, input);
		});
		registerCommandWithEvent(DriveChannels.trash, (event, id) => {
			trusted.assert(event);
			return drive.trash(id);
		});
		registerCommandWithEvent(DriveChannels.download, async (event, id) => {
			const window = trusted.assert(event);
			const { file, name } = await drive.downloadInfo(id);
			const options = { defaultPath: name, title: 'Download from Google Drive' };
			const selected = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options);
			if (!selected.filePath) return '';
			await drive.download(id, selected.filePath, file);
			return selected.filePath;
		});
		registerCommandWithEvent(DriveChannels.chooseFolder, async (event) => {
			const window = trusted.assert(event);
			const options: Electron.OpenDialogOptions = { title: 'Choose a folder to back up to Google Drive', properties: ['openDirectory'] };
			const selected = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
			this.selectedFolder = selected.filePaths[0];
			return this.selectedFolder;
		});
		registerCommandWithEvent(DriveChannels.sync, (event, folderPath) => {
			trusted.assert(event);
			if (!this.selectedFolder || folderPath !== this.selectedFolder) throw new Error('Choose the local folder before backing it up.');
			return drive.sync(join(this.selectedFolder));
		});
	}
}
