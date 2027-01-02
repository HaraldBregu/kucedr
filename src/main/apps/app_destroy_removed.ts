import { destroyApp } from './app_destroy';
import { listApps } from './app_list';
import { openAppWindows } from './app_render';

export function destroyRemovedApps(): void {
	const installed = new Set(listApps().map((app) => app.id));
	for (const id of [...openAppWindows.keys()]) {
		if (!installed.has(id)) destroyApp(id);
	}
}
