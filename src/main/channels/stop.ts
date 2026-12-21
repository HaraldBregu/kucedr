import { channelsChanged } from './changed';
import { running } from './running';

export function stopChannel(id: string): void {
	const entry = running.get(id);
	if (!entry) return;
	running.delete(id);
	clearTimeout(entry.retry);
	try {
		entry.post?.({ type: 'stop' });
	} catch {
		// The process is gone already.
	}
	entry.kill?.();
	channelsChanged();
}
