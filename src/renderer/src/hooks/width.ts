import { useState } from 'react';
import { useNarrow } from './narrow';

const MIN_WIDTH = 240;
const NARROW_MIN_WIDTH = 200;
const MAX_WIDTH = 640;

export function useWidth(key: string, max = MAX_WIDTH, initial = 384, least?: number): { width: number; min: number; max: number; resize: (next: number) => void } {
	const [stored, setStored] = useState(() => Number(localStorage.getItem(key)) || initial);
	const narrow = useNarrow();
	const min = least ?? (narrow ? NARROW_MIN_WIDTH : MIN_WIDTH);
	return {
		width: Math.max(min, stored),
		min,
		max,
		resize: (next) => {
			const clamped = Math.min(max, Math.max(min, next));
			setStored(clamped);
			localStorage.setItem(key, String(clamped));
		},
	};
}
