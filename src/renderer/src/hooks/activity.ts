import { useEffect, useState } from 'react';
import type { CodingActivity } from '@shared/coding_types';

const EMPTY: CodingActivity = { sessions: [], approvals: [] };

export function useActivity(): CodingActivity {
	const [activity, setActivity] = useState<CodingActivity>(EMPTY);
	useEffect(() => {
		const load = (): void => void window.coder.activity().then(setActivity).catch(() => undefined);
		load();
		return window.coder.onActivityChanged(load);
	}, []);
	return activity;
}
