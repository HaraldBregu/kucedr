export const channelWatchers = new Set<() => void>();

/** Tells the windows that a channel's state changed. */
export function channelsChanged(): void {
	for (const watcher of channelWatchers) watcher();
}
