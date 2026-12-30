import { BrowserWindow } from 'electron';
import { AgentChannels, RealtimeVoiceChannels } from '../../shared/ipc_channels_definitions';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { workspaceScope } from '../workspaces/scope';
import { treeWorkspace } from '../git/place';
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
}

export class RealtimeVoiceIpc implements IpcModule<RealtimeVoiceIpcDependencies> {
	readonly name = 'realtime-voice';

	register(
		{ voice, windows, apps }: RealtimeVoiceIpcDependencies,
		eventBus: EventBus
	): void {
		const trusted = new TrustedRenderer(windows, apps);
		trusted.commandWithEvent(RealtimeVoiceChannels.startSession, (event, request) => {
			const start = () => voice.start(windowId(event.sender), request);
			const tree = treeWorkspace(request.chatSessionId);
			return tree ? workspaceScope.run(tree, start) : start();
		});
		trusted.commandWithEvent(RealtimeVoiceChannels.appendAudio, (event, sessionId, audio) =>
			voice.appendAudio(windowId(event.sender), sessionId, audio)
		);
		trusted.commandWithEvent(RealtimeVoiceChannels.interruptSession, (event, sessionId) =>
			voice.interrupt(windowId(event.sender), sessionId)
		);
		trusted.commandWithEvent(RealtimeVoiceChannels.continueAsText, async (event, sessionId) => {
			const id = windowId(event.sender);
			const chatSessionId = await voice.continueAsText(id, sessionId);
			if (!chatSessionId) return;
			eventBus.sendTo(id, AgentChannels.openSession, {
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
