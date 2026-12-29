import { useEffect, useRef, useState, type RefObject } from 'react';

// A message taller than this folds to its first lines (max-h-40).
const LONG = 240;

// Whether what the ref holds is tall enough to fold, measured only when on.
export function useFold(on: boolean): [RefObject<HTMLDivElement | null>, boolean] {
	const ref = useRef<HTMLDivElement>(null);
	const [long, setLong] = useState(false);
	useEffect(() => {
		const element = ref.current;
		if (!on || !element) return;
		const observer = new ResizeObserver(() => setLong(element.offsetHeight > LONG));
		observer.observe(element);
		return () => observer.disconnect();
	}, [on]);
	return [ref, long];
}
