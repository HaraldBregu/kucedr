import { useEffect, useState } from 'react';
import type { ScriptRun } from '@shared/run_types';

export function useRuns(): ScriptRun[] {
	const [runs, setRuns] = useState<ScriptRun[]>([]);
	useEffect(() => {
		const load = (): void => void window.scripts.runs().then(setRuns).catch(() => undefined);
		load();
		return window.scripts.onRunsChanged(load);
	}, []);
	return runs;
}
