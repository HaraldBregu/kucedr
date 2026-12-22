import { BrowserWindow, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { AgentChannels, TerminalChannels } from '../../shared/ipc_channels_definitions';
import {
	terminalPrograms,
	type TerminalCreateRequest,
	type TerminalKillRequest,
	type TerminalResizeRequest,
	type TerminalWriteRequest,
} from '../../shared/terminal';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { botNeeds } from '../bots/needs';
import { installed } from '../coding/agents/installed';
import type { EventBus } from '../event_bus';
import type { AppRegistry } from '../apps/app_registry';
import type { LoggerService } from '../shared';
import type { PtyManager } from '../terminal/manager';
import { typed } from '../terminal/typed';
import type { WindowContextManager } from '../window_context';
import { boundWorkspaces } from '../workspaces/bound';
import { sendToWorkspace } from '../workspaces/send';
import { wrapIpcHandler } from './core/error_handler';
import type { IpcModule } from './core/module';

const terminalIdPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{7,127}$/;
const maximumTerminalDataLength = 1024 * 1024;
const maximumCwdLength = 4096;
const maximumDimension = 1000;

export interface TerminalIpcDeps {
	readonly logger: LoggerService;
	readonly manager: PtyManager;
	readonly windows: WindowContextManager;
	readonly apps: AppRegistry;
}

export class TerminalIpc implements IpcModule<TerminalIpcDeps> {
	readonly name = 'terminal';

	register({ logger, manager, windows, apps }: TerminalIpcDeps, _eventBus: EventBus): void {
		ipcMain.handle(
			TerminalChannels.create,
			wrapIpcHandler(async (event, value: unknown) => {
				this.assertTrustedSender(event, windows, apps);
				const request = this.createRequest(value);
				return manager.create(event.sender, request);
			}, TerminalChannels.create)
		);

		ipcMain.handle(
			TerminalChannels.kill,
			wrapIpcHandler((event, value: unknown) => {
				this.assertTrustedSender(event, windows, apps);
				const request = this.killRequest(value);
				return manager.kill(event.sender.id, request.id);
			}, TerminalChannels.kill)
		);

		// The coding agents' programs installed on this computer, for a bot's "start terminal" menu.
		ipcMain.handle(
			TerminalChannels.programs,
			wrapIpcHandler((event) => {
				this.assertTrustedSender(event, windows, apps);
				return terminalPrograms.filter((program) => {
					try {
						return Boolean(installed(program));
					} catch {
						return false;
					}
				});
			}, TerminalChannels.programs)
		);

		ipcMain.on(TerminalChannels.write, (event, value: unknown) => {
			try {
				this.assertTrustedSender(event, windows, apps);
				const request = this.writeRequest(value);
				manager.write(event.sender.id, request.id, request.data);
				// The user answers what the bot's program waits on; most programs tell no answer themselves.
				if (typed(request.data) && botNeeds.delete(request.id))
					sendToWorkspace(boundWorkspaces.get(event.sender.id) ?? DEFAULT_WORKSPACE, AgentChannels.sessionsChanged);
			} catch (error) {
				logger.warn('TerminalIpc', 'Rejected terminal input', error);
			}
		});

		ipcMain.on(TerminalChannels.resize, (event, value: unknown) => {
			try {
				this.assertTrustedSender(event, windows, apps);
				const request = this.resizeRequest(value);
				manager.resize(event.sender.id, request.id, request.cols, request.rows);
			} catch (error) {
				logger.warn('TerminalIpc', 'Rejected terminal resize', error);
			}
		});

		ipcMain.on(TerminalChannels.detach, (event, value: unknown) => {
			try {
				this.assertTrustedSender(event, windows, apps);
				const request = this.killRequest(value);
				manager.detach(event.sender.id, request.id);
			} catch (error) {
				logger.warn('TerminalIpc', 'Rejected terminal detach', error);
			}
		});

		logger.info('TerminalIpc', `Registered ${this.name} module`);
	}

	private assertTrustedSender(
		event: IpcMainEvent | IpcMainInvokeEvent,
		windows: WindowContextManager,
		apps: AppRegistry
	): void {
		if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) {
			throw new Error('Terminal IPC is restricted to the main frame.');
		}
		if (apps.has(event.sender)) {
			throw new Error('Terminal IPC is unavailable to app views.');
		}
		const window = BrowserWindow.fromWebContents(event.sender);
		if (!window || window.webContents !== event.sender || !windows.has(window.id)) {
			throw new Error('Terminal IPC is unavailable to this renderer.');
		}
	}

	private createRequest(value: unknown): TerminalCreateRequest {
		const record = this.record(value);
		const id = this.id(record.id);
		const cols = this.dimension(record.cols, 'columns');
		const rows = this.dimension(record.rows, 'rows');
		if (
			record.cwd !== undefined &&
			(typeof record.cwd !== 'string' ||
				record.cwd.length === 0 ||
				record.cwd.length > maximumCwdLength ||
				record.cwd.includes('\0'))
		) {
			throw new Error('Terminal working directory is invalid.');
		}
		const program = terminalPrograms.find((name) => name === record.program);
		if (record.program !== undefined && !program) throw new Error('Terminal program is invalid.');
		// A bot chat's terminal is known by the chat id.
		if (record.session !== undefined && record.session !== id) throw new Error('Terminal chat is invalid.');
		return {
			id,
			cols,
			rows,
			...(record.cwd === undefined ? {} : { cwd: record.cwd }),
			...(program ? { program } : {}),
			...(typeof record.session === 'string' ? { session: record.session } : {}),
		};
	}

	private writeRequest(value: unknown): TerminalWriteRequest {
		const record = this.record(value);
		if (
			typeof record.data !== 'string' ||
			record.data.length === 0 ||
			record.data.length > maximumTerminalDataLength
		) {
			throw new Error('Terminal input is invalid.');
		}
		return { id: this.id(record.id), data: record.data };
	}

	private resizeRequest(value: unknown): TerminalResizeRequest {
		const record = this.record(value);
		return {
			id: this.id(record.id),
			cols: this.dimension(record.cols, 'columns'),
			rows: this.dimension(record.rows, 'rows'),
		};
	}

	private killRequest(value: unknown): TerminalKillRequest {
		return { id: this.id(this.record(value).id) };
	}

	private record(value: unknown): Record<string, unknown> {
		if (typeof value !== 'object' || value === null || Array.isArray(value)) {
			throw new Error('Terminal request must be an object.');
		}
		return value as Record<string, unknown>;
	}

	private id(value: unknown): string {
		if (typeof value !== 'string' || !terminalIdPattern.test(value)) {
			throw new Error('Terminal session ID is invalid.');
		}
		return value;
	}

	private dimension(value: unknown, label: string): number {
		if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > maximumDimension) {
			throw new Error(`Terminal ${label} must be an integer from 1 to ${maximumDimension}.`);
		}
		return value as number;
	}
}
