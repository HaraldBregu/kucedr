import { BrowserWindow } from 'electron';
import { AgentChannels, RealtimeVoiceChannels } from '../../shared/ipc_channels_definitions';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { workspaceScope } from '../workspaces/scope';
import type { EventBus } from '../event_bus';
import type { AppRegistry } from '../apps/app_registry';
import type { WindowContextManager } from '../window_context';
import type { RealtimeVoiceManager } from '../agent/realtime_voice';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';

export interface RealtimeVoiceIpcDependencies {
	voice: RealtimeVoiceManager;
	windows: WindowContextManager;
	apps: AppRegistry;
	openMain?: () => void;
}

export class RealtimeVoiceIpc implements IpcModule<RealtimeVoiceIpcDependencies> {
	readonly name = 'realtime-voice';

	register(
		{ voice, windows, apps, openMain }: RealtimeVoiceIpcDependencies,
		eventBus: EventBus
	): void {
		const trusted = new TrustedRenderer(windows, apps);
		trusted.commandWithEvent(RealtimeVoiceChannels.startSession, (event, request) =>
			voice.start(windowId(event.sender), request)
		);
		trusted.commandWithEvent(RealtimeVoiceChannels.appendAudio, (event, sessionId, audio) =>
			voice.appendAudio(windowId(event.sender), sessionId, audio)
		);
		trusted.commandWithEvent(RealtimeVoiceChannels.interruptSession, (event, sessionId) =>
			voice.interrupt(windowId(event.sender), sessionId)
		);
		trusted.commandWithEvent(RealtimeVoiceChannels.continueAsText, async (event, sessionId) => {
			const chatSessionId = await voice.continueAsText(windowId(event.sender), sessionId);
			if (!chatSessionId) return;
			openMain?.();
			eventBus.broadcast(AgentChannels.openSession, {
				sessionId: chatSessionId,
				workspaceId: workspaceScope.getStore()?.id ?? DEFAULT_WORKSPACE,
			});
		});
		trusted.commandWithEvent(RealtimeVoiceChannels.stopSession, (event, sessionId) =>
			voice.stop(windowId(event.sender), sessionId)
		);
	}
}

function windowId(sender: Electron.WebContents): number {
	const window = BrowserWindow.fromWebContents(sender);
	if (!window || window.isDestroyed()) throw new Error('Realtime voice requires an active window.');
	return window.id;
}
