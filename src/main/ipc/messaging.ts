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

const status = (): MessagingStatus =>
	getMessaging()?.status() ?? { enabled: getAgentMessaging(), available: false, address: null };

export class MessagingIpc implements IpcModule<{ windows: WindowContextManager; apps: AppRegistry }> {
	readonly name = 'messaging';

	register({ windows, apps }: { windows: WindowContextManager; apps: AppRegistry }, _eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		trusted.query(AppChannels.messagingStatus, () => status());
		trusted.command(AppChannels.messagingSet, (enabled) => {
			setAgentMessaging(z.boolean().parse(enabled));
			getMessaging()?.sync();
			return status();
		});
	}
}
