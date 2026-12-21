import { useEffect } from 'react';
import { router } from '../router';
import { IS_MAC } from '@/lib/platform';

export function useMouseNavigation(): void {
	useEffect(() => {
		if (!IS_MAC) return;

		const handleMouseUp = (event: MouseEvent): void => {
			if (event.target instanceof Element && event.target.closest('[data-browser-pane]')) return;
			if (event.button === 3) void router.navigate(-1);
			if (event.button === 4) void router.navigate(1);
		};

		window.addEventListener('mouseup', handleMouseUp);
		return () => window.removeEventListener('mouseup', handleMouseUp);
	}, []);
}
