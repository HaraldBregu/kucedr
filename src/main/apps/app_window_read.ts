import { readFileSync } from 'node:fs';
import type { AppWindowSettings } from '../../shared/app_window_settings';
import { isAppWindowSettings } from '../../shared/app_window_validate';
import { appWindowPath } from './app_window_path';

export function readAppWindow(id: string): AppWindowSettings | undefined {
	try {
		const settings: unknown = JSON.parse(readFileSync(appWindowPath(id), 'utf8'));
		return isAppWindowSettings(settings) ? settings : undefined;
	} catch {
		return undefined;
	}
}
