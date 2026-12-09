import { z } from 'zod';
import type { MessagingStatus } from '../../shared/messaging';
import { AppChannels } from '../../shared/ipc_channels_definitions';
import type { AppRegistry } from '../apps/app_registry';
import type { EventBus } from '../event_bus';
import { getMessaging } from '../messaging/current';
import { getAgentMessaging, setAgentMessaging } from '../settings_store';
import type { WindowContextManager } from '../window_context';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';

const OFF: MessagingStatus = {
	enabled: false,
	available: false,
	handle: null,
	contacts: [],
	inbox: [],
	outbox: [],
};

const status = (): MessagingStatus => getMessaging()?.status() ?? { ...OFF, enabled: getAgentMessaging() };

export class MessagingIpc implements IpcModule<{ windows: WindowContextManager; apps: AppRegistry }> {
	readonly name = 'messaging';

	register({ windows, apps }: { windows: WindowContextManager; apps: AppRegistry }, _eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		trusted.query(AppChannels.messagingStatus, () => status());
		trusted.command(AppChannels.messagingSet, (enabled) => {
			setAgentMessaging(z.boolean().parse(enabled));
			return status();
		});
		trusted.command(AppChannels.messagingSync, async () => {
			await getMessaging()?.sync().catch(() => undefined);
			return status();
		});
		trusted.command(AppChannels.messagingDecide, (handle, decision) => {
			getMessaging()?.decide(z.string().parse(handle), z.enum(['accepted', 'blocked']).parse(decision));
			return status();
		});
		trusted.command(AppChannels.messagingRead, (id) => {
			getMessaging()?.markRead(z.string().parse(id));
			return status();
		});
		trusted.command(AppChannels.messagingRemove, (id) => {
			getMessaging()?.remove(z.string().parse(id));
			return status();
		});
	}
}
