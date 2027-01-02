import { useCallback, useState } from 'react';

export function usePanelHidden(fold: boolean): { readonly hidden: boolean; readonly toggle: () => void } {
	const [hidden, setHidden] = useState(() => localStorage.getItem('chat-panel-hidden') === '1');
	const [foldSeen, setFoldSeen] = useState(false);
	const [folded, setFolded] = useState(false);
	if (fold !== foldSeen) {
		setFoldSeen(fold);
		if (fold && !hidden) setHidden(true);
		if (!fold && folded && hidden) setHidden(false);
		setFolded(fold && !hidden);
	}
	const toggle = useCallback((): void => {
		setHidden(!hidden);
		setFolded(false);
		localStorage.setItem('chat-panel-hidden', hidden ? '0' : '1');
	}, [hidden]);
	return { hidden, toggle };
}
