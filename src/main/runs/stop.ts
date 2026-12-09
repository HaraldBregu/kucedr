import { liveRuns } from './state';

export function stopRun(id: string): boolean {
	const live = liveRuns.get(id);
	live?.stop();
	return live !== undefined;
}
