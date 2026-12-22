import { BrowserWindow, desktopCapturer } from 'electron';
import { driverCall, DRIVER_SESSION } from './driver';
import { pointerWindow } from './pointer';

interface Shown {
	readonly window_id: number;
	readonly pid?: number | null;
	readonly z_index?: number | null;
	readonly bounds: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

export async function ownsPoint(x: number, y: number, signal?: AbortSignal): Promise<boolean> {
	const reply = await driverCall('list_windows', { session: DRIVER_SESSION, on_screen_only: true }, signal);
	if (reply.isError || !reply.json) throw new Error(reply.text || 'The open windows could not be listed.');
	const skipped = pointerWindow();
	const holds = (bounds: Shown['bounds']): boolean =>
		x >= bounds.x && x < bounds.x + bounds.width && y >= bounds.y && y < bounds.y + bounds.height;
	if (
		process.platform === 'darwin' &&
		BrowserWindow.getAllWindows().some(
			(window) =>
				window.isAlwaysOnTop() &&
				window.isVisible() &&
				holds(window.getBounds()) &&
				Number(window.getMediaSourceId().split(':')[1]) !== skipped
		)
	)
		return true;
	const { windows } = JSON.parse(reply.json) as { windows: Shown[] };
	const under = windows.filter(({ window_id, bounds }) => window_id !== skipped && holds(bounds));
	const own = under.filter(({ pid }) => pid === process.pid).map(({ z_index }) => z_index ?? Infinity);
	if (!own.length) return false;
	const seen =
		process.platform === 'win32'
			? (await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 } })).map(({ id }) => Number(id.split(':')[1]))
			: undefined;
	return !under.some(
		({ window_id, pid, z_index }) => pid !== process.pid && (z_index ?? -1) > Math.max(...own) && (seen?.includes(window_id) ?? true)
	);
}
