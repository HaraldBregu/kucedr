import type { EventBus } from '../event_bus';
import type { AppRegistry } from '../apps/app_registry';
import type { WindowContextManager } from '../window_context';
import { EventsChannels } from '../../shared/ipc_channels_definitions';
import { board } from '../events';
import { registerQueryWithEvent } from './core/gateway';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';

export interface EventsIpcDependencies {
	windows: WindowContextManager;
	apps: AppRegistry;
}

export class EventsIpc implements IpcModule<EventsIpcDependencies> {
	readonly name = 'events';

	register({ windows, apps }: EventsIpcDependencies, eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);

		registerQueryWithEvent(EventsChannels.board, (event) => {
			trusted.assert(event);
			return [...board().values()];
		});
		eventBus.on('work:event', () => eventBus.broadcastToWindows(EventsChannels.changed, null));
	}
}
