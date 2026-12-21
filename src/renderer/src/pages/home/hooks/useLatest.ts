import { useLayoutEffect, type RefObject } from 'react';
import type { StickToBottomContext } from '@/hooks/use-stick-to-bottom';

// Opens a chat on its last message at once; without it the list scrolls down to it every time a chat is chosen.
export function useLatest(scroll: RefObject<StickToBottomContext | null>, sessionId: string, loading: boolean): void {
	useLayoutEffect(() => {
		if (loading) return;
		void scroll.current?.scrollToBottom('instant');
	}, [scroll, sessionId, loading]);
}
