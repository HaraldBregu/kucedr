import { useEffect, useEffectEvent } from 'react';
import { flushSync } from 'react-dom';

// "Select all" of a page starts at its body: what was not drawn yet is drawn first, so that a copy holds everything.
export function useWhole(draw: () => void): void {
	const rest = useEffectEvent(draw);
	useEffect(() => {
		const start = (event: Event): void => {
			if (event.target === document.body) flushSync(() => rest());
		};
		document.addEventListener('selectstart', start);
		return () => document.removeEventListener('selectstart', start);
	}, []);
}
