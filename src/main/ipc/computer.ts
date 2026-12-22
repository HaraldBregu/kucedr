import { systemPreferences } from 'electron';
import { z } from 'zod';
import type { ComputerStatus } from '../../shared/computer';
import { AppChannels } from '../../shared/ipc_channels_definitions';
import { allowedChats } from '../computer/allowed';
import { stopDriver } from '../computer/driver';
import { getComputerUse, setComputerUse } from '../settings_store';
import type { AppRegistry } from '../apps/app_registry';
import type { EventBus } from '../event_bus';
import type { WindowContextManager } from '../window_context';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';

function status(): ComputerStatus {
	const mac = process.platform === 'darwin';
	return {
		enabled: getComputerUse(),
		accessibility: mac ? systemPreferences.isTrustedAccessibilityClient(false) : null,
		screenRecording: mac ? systemPreferences.getMediaAccessStatus('screen') : null,
	};
}

export class ComputerIpc implements IpcModule<{ windows: WindowContextManager; apps: AppRegistry }> {
	readonly name = 'computer';

	register({ windows, apps }: { windows: WindowContextManager; apps: AppRegistry }, _eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		trusted.query(AppChannels.computerStatus, () => status());
		trusted.command(AppChannels.computerSet, (enabled) => {
			setComputerUse(z.boolean().parse(enabled));
			if (!getComputerUse()) {
				stopDriver();
				allowedChats.clear();
			}
			return status();
		});
		// macOS shows its own Accessibility prompt the first time; later it only opens Settings.
		trusted.command(AppChannels.computerAskAccessibility, () => {
			if (process.platform === 'darwin') systemPreferences.isTrustedAccessibilityClient(true);
			return status();
		});
	}
}
