import { useCallback, useEffect, useState } from 'react';
import type { FollowingWindow } from '@shared/follows';

// Whether a window follows the user to every desktop, and how to change it.
export function useFollows(window: FollowingWindow): [boolean, (enabled: boolean) => void] {
	const [follows, setFollows] = useState(false);
	useEffect(() => {
		void globalThis.window.app
			.getFollows(window)
			.then(setFollows)
			.catch(() => undefined);
		return globalThis.window.app.onFollowsChanged((change) => change.window === window && setFollows(change.enabled));
	}, [window]);
	const change = useCallback(
		(enabled: boolean): void => {
			setFollows(enabled);
			void globalThis.window.app.setFollows(window, enabled).catch(() => setFollows(!enabled));
		},
		[window]
	);
	return [follows, change];
}
