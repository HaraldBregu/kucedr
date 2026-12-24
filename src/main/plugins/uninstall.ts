import { destroyRemovedApps } from '../apps/app_destroy_removed';
import { deleteProvider } from '../settings_store';
import { removePlugin } from './plugins_remove';

export async function uninstallPlugin(id: string): Promise<void> {
	await removePlugin(id);
	deleteProvider(id, 'models');
	deleteProvider(id, 'databases');
	destroyRemovedApps();
}
