import { useEffect, useRef } from 'react';
import { usePageContext } from '@/components/app/base/page/hooks/use-page-context';

// Folds the app's sidebar while the terminal fills the page, and opens it again after when it was open.
export function Fold({ when }: { readonly when: boolean }): null {
	const { state, dispatch } = usePageContext();
	const folded = useRef(false);
	useEffect(() => {
		if (when && state.sidebarOpen) {
			folded.current = true;
			dispatch({ type: 'SIDEBAR_OPEN_SET', open: false });
		}
		if (!when && folded.current) {
			folded.current = false;
			dispatch({ type: 'SIDEBAR_OPEN_SET', open: true });
		}
	}, [when, state.sidebarOpen, dispatch]);
	return null;
}
