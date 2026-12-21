import { useEffect, useRef } from 'react';
import { usePageContext } from '@/components/app/base/page/hooks/use-page-context';

// Folds the app's sidebar when the terminal comes to fill the page, if it is open, and opens it again when the terminal
// gives the page back, if it is still folded; in between it opens and folds as the user likes.
export function Fold({ when }: { readonly when: boolean }): null {
	const { state, dispatch } = usePageContext();
	const open = useRef(state.sidebarOpen);
	useEffect(() => {
		open.current = state.sidebarOpen;
	}, [state.sidebarOpen]);
	const folded = useRef(false);
	useEffect(() => {
		if (when && open.current) {
			folded.current = true;
			dispatch({ type: 'SIDEBAR_OPEN_SET', open: false });
		}
		if (!when && folded.current) {
			folded.current = false;
			if (!open.current) dispatch({ type: 'SIDEBAR_OPEN_SET', open: true });
		}
	}, [when, dispatch]);
	return null;
}
