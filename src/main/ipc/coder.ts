import { BrowserWindow, Notification } from 'electron';
import { AgentChannels, CodingChannels, WindowChannels } from '../../shared/ipc_channels_definitions';
import { isCodingSettings } from '../../shared/coding_types';
import type { Coding } from '../coding';
import type { CodingSessions } from '../coding/background';
import { getLanguage, getNotificationsEnabled } from '../settings_store';
import { loadTranslations } from '../i18n';
import type { EventBus } from '../event_bus';
import type { AppRegistry } from '../apps/app_registry';
import { isBundledApp } from '../apps/app_bundled';
import type { WindowContextManager } from '../window_context';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';
import { phrase } from '../phrase';

const CODING_APP_ID = 'coder';

interface CodingIpcDependencies {
	readonly coding: Coding;
	readonly sessions: CodingSessions;
	readonly appRegistry: AppRegistry;
	readonly windows: WindowContextManager;
}

export class CoderIpc implements IpcModule<CodingIpcDependencies> {
	readonly name = 'coder';

	register({ coding, sessions, appRegistry, windows }: CodingIpcDependencies, eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, appRegistry);
		const assertCodingCaller = (event: Electron.IpcMainInvokeEvent): void => {
			if (appRegistry.has(event.sender)) {
				if (appRegistry.resolve(event.sender) === CODING_APP_ID && isBundledApp(CODING_APP_ID)) return;
				throw new Error('Coding is only available to the Coding app.');
			}
			trusted.assert(event);
		};
		registerCommandWithEvent(CodingChannels.setApiKey, (event, key, runtime, provider) => {
			assertCodingCaller(event);
			if (provider !== undefined && typeof provider !== 'string') throw new Error('Invalid provider.');
			return coding.setApiKey(key, runtime, provider);
		});
		registerQueryWithEvent(CodingChannels.savedKeys, (event) => {
			assertCodingCaller(event);
			return coding.savedKeys();
		});
		registerQueryWithEvent(CodingChannels.listHarnesses, async (event, versions?: boolean) => {
			assertCodingCaller(event);
			if (versions === true) await coding.readVersions();
			return coding.listHarnesses();
		});
		registerQueryWithEvent(CodingChannels.getSettings, (event, runtime) => {
			assertCodingCaller(event);
			return coding.getSettings(runtime);
		});
		registerCommandWithEvent(CodingChannels.saveSettings, (event, settings) => {
			assertCodingCaller(event);
			if (!isCodingSettings(settings)) throw new Error('Invalid coding settings.');
			return coding.saveSettings(settings);
		});
		registerQueryWithEvent(CodingChannels.listModels, (event, runtime, terminal) => {
			assertCodingCaller(event);
			return coding.listModels(runtime, terminal === true);
		});
		registerQueryWithEvent(CodingChannels.listCommands, (event, runtime) => {
			assertCodingCaller(event);
			return coding.listCommands(runtime);
		});
		registerCommandWithEvent(CodingChannels.connect, (event, runtime) => {
			assertCodingCaller(event);
			const callerId = event.sender.id;
			const cancel = (): void => {
				coding.cancelLogin(callerId);
			};
			event.sender.once('destroyed', cancel);
			return coding
				.connect(
					callerId,
					(authEvent) => {
						if (!event.sender.isDestroyed()) event.sender.send(CodingChannels.authEvent, authEvent);
					},
					runtime
				)
				.finally(() => event.sender.removeListener('destroyed', cancel));
		});
		registerCommandWithEvent(CodingChannels.cancelLogin, (event) => {
			assertCodingCaller(event);
			return coding.cancelLogin(event.sender.id);
		});
		registerCommandWithEvent(CodingChannels.answerLogin, (event, answer, provider) => {
			assertCodingCaller(event);
			if (typeof answer !== 'string') throw new Error('Invalid sign-in answer.');
			if (provider !== undefined && typeof provider !== 'string') throw new Error('Invalid provider.');
			return coding.answerLogin(event.sender.id, answer, provider);
		});
		registerCommandWithEvent(CodingChannels.disconnect, (event, runtime, account) => {
			assertCodingCaller(event);
			if (account !== undefined && typeof account !== 'string') throw new Error('Invalid coding account.');
			return coding.disconnect(runtime, account);
		});
		registerQueryWithEvent(CodingChannels.activity, (event) => {
			trusted.assert(event);
			return sessions.activity();
		});
		registerCommandWithEvent(CodingChannels.activityRespond, (event, requestId, approved) => {
			trusted.assert(event);
			return sessions.respond(String(requestId), approved === true);
		});
		registerCommandWithEvent(CodingChannels.activityStop, (event, sessionId) => {
			trusted.assert(event);
			return sessions.stopSession(String(sessionId));
		});
		registerCommandWithEvent(CodingChannels.activityResume, (event, sessionId) => {
			trusted.assert(event);
			return sessions.resume(String(sessionId));
		});
		registerCommandWithEvent(CodingChannels.activitySend, (event, sessionId, text) => {
			trusted.assert(event);
			if (typeof text !== 'string' || !text.trim()) throw new Error('Invalid message.');
			return sessions.message(String(sessionId), text.trim());
		});
		registerCommandWithEvent(CodingChannels.activityDelete, (event, sessionId) => {
			trusted.assert(event);
			return sessions.remove(String(sessionId));
		});
		registerQueryWithEvent(CodingChannels.activityLog, (event, sessionId) => {
			trusted.assert(event);
			return sessions.log(String(sessionId));
		});
		sessions.onChange = () => eventBus.broadcastToWindows(CodingChannels.activityChanged, null);
		sessions.onApproval = (approval) => {
			// A bot chat on a coding agent lists what it waits for.
			eventBus.broadcastToWindows(AgentChannels.sessionsChanged);
			if (BrowserWindow.getFocusedWindow()) return;
			if (!getNotificationsEnabled() || !Notification.isSupported()) return;
			const notification = new Notification({
				title: approval.harness || phrase('codingAgent'),
				body: (
					loadTranslations(getLanguage(), 'main') as unknown as {
						notifications: { run: Record<string, string> };
					}
				).notifications.run.approval,
			});
			notification.on('click', () => {
				const window = BrowserWindow.getAllWindows().find((item) => !item.isDestroyed());
				if (!window) return;
				window.show();
				window.focus();
				window.webContents.send(WindowChannels.openRoute, 'activity');
			});
			notification.show();
		};
	}
}
