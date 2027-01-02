import { formatDuration } from '@/components/prompt-kit/duration';

// How long a command took, in minutes and hours when it was that long.
export function time(ms: number): string {
	const minutes = Math.floor(ms / 60_000);
	if (!minutes) return formatDuration(ms);
	return minutes < 60 ? `${minutes}m ${Math.floor(ms / 1000) % 60}s` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
