import { BrowserWindow, dialog } from 'electron';
import path from 'node:path';
import { DataChannels } from '../../shared/ipc_channels_definitions';
import type { DataScope } from '../../shared/data_types';
import type { EveryChat } from '../chats';
import { DataController } from '../data/data_controller';
import { normalizeDataScope } from '../data/data_scope';
import { getChatRetention, setChatRetention } from '../retention/state';
import { sweepChats } from '../retention/sweep';
import type { EventBus } from '../event_bus';
import type { IpcModule } from './core/module';
import type { AppRegistry } from '../apps/app_registry';
import type { WindowContextManager } from '../window_context';
import { TrustedRenderer } from './core/trusted';
import { phrase } from '../phrase';

export interface DataIpcDeps {
	chats: EveryChat;
	windows: WindowContextManager;
	apps: AppRegistry;
}

export class DataIpc implements IpcModule<DataIpcDeps> {
	readonly name = 'data';

	register({ chats, windows, apps }: DataIpcDeps, _eventBus: EventBus): void {
		const controller = new DataController(chats);
		const trusted = new TrustedRenderer(windows, apps);
		trusted.query(DataChannels.listScopes, () => controller.listScopes());
		trusted.query(DataChannels.getStorageUsage, () => controller.getStorageUsage());
		trusted.commandWithEvent(DataChannels.export, async (event, input) => {
			const scope = normalizeDataScope(input);
			const extension = scope.kind === 'memory' ? 'md' : 'json';
			const options = {
				title: phrase('exportData'),
				defaultPath: `${this.fileName(scope)}.${extension}`,
				filters: [{ name: phrase('exportFilter'), extensions: [extension] }],
			};
			const window = BrowserWindow.fromWebContents(event.sender);
			const result = await (window
				? dialog.showSaveDialog(window, options)
				: dialog.showSaveDialog(options));
			if (result.canceled || !result.filePath) return undefined;
			return controller.export(scope, path.resolve(result.filePath));
		});
		trusted.commandWithEvent(DataChannels.exportAll, async (event) => {
			const options = {
				title: phrase('exportAll'),
				defaultPath: 'kucedr-data-export.json',
				filters: [{ name: phrase('exportFilter'), extensions: ['json'] }],
			};
			const window = BrowserWindow.fromWebContents(event.sender);
			const result = await (window
				? dialog.showSaveDialog(window, options)
				: dialog.showSaveDialog(options));
			if (result.canceled || !result.filePath) return undefined;
			return controller.exportAll(path.resolve(result.filePath));
		});
		const sweep = (): void => void sweepChats(chats).catch(() => undefined);
		trusted.query(DataChannels.getChatRetention, () => getChatRetention());
		trusted.command(DataChannels.setChatRetention, (days) => {
			const saved = setChatRetention(days);
			sweep();
			return saved;
		});
		trusted.query(DataChannels.previewPurge, (input) => {
			return controller.previewPurge(normalizeDataScope(input));
		});
		trusted.commandWithEvent(DataChannels.purge, async (event, input, confirmationId) => {
			const scope = normalizeDataScope(input);
			const remoteNamespace =
				scope.kind === 'rag' &&
				(scope.mode === 'remote_namespace' || scope.mode === 'remote_all_namespaces');
			if (typeof confirmationId !== 'string' || !confirmationId.trim()) {
				throw new Error('A purge confirmation ID is required.');
			}
			const options = {
				type: 'warning' as const,
				buttons: [phrase('cancel'), remoteNamespace ? phrase('purgeRemoteButton') : phrase('purgeLocalButton')],
				cancelId: 0,
				defaultId: 0,
				noLink: true,
				message: remoteNamespace
					? phrase('purgeRemote')
					: phrase('purgeLocal'),
					detail: `${this.scopeDescription(scope)}\n\n${
					remoteNamespace
						? scope.kind === 'rag' && scope.mode === 'remote_all_namespaces'
							? phrase('purgeRemoteAllDetail')
							: phrase('purgeRemoteDetail')
						: phrase('purgeLocalDetail')
				}`,
			};
			const window = BrowserWindow.fromWebContents(event.sender);
			const result = await (window
				? dialog.showMessageBox(window, options)
				: dialog.showMessageBox(options));
			if (result.response !== 1) return undefined;
			return controller.purge(scope, confirmationId.trim());
		});
	}

	private fileName(scope: DataScope): string {
		if (scope.kind === 'sessions') return 'kucedr-sessions-export';
		if (scope.kind === 'memory') return 'kucedr-memory-export';
		return `kucedr-rag-${scope.indexName}-export`;
	}

	private scopeDescription(scope: DataScope): string {
		if (scope.kind === 'sessions') return phrase('purgeSessions', { count: scope.sessionIds.length });
		if (scope.kind === 'memory') return phrase('purgeMemory');
		if (scope.mode === 'local_namespace') {
			return phrase('purgeLocalNamespace', { indexName: scope.indexName, generation: scope.generation });
		}
		if (scope.mode === 'remote_namespace') {
			return phrase('purgeRemoteNamespace', { indexName: scope.indexName, generation: scope.generation });
		}
		if (scope.mode === 'remote_all_namespaces') {
			return phrase('purgeRemoteNamespaces', { indexName: scope.indexName });
		}
		return phrase('purgeLocalIndex', { indexName: scope.indexName });
	}
}
