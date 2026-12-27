import { useState } from 'react';
import { useNarrow } from './narrow';

const MIN_WIDTH = 240;
const NARROW_MIN_WIDTH = 200;
const MAX_WIDTH = 640;

export function useWidth(key: string): { width: number; min: number; max: number; resize: (next: number) => void } {
	const [stored, setStored] = useState(() => Number(localStorage.getItem(key)) || 384);
	const min = useNarrow() ? NARROW_MIN_WIDTH : MIN_WIDTH;
	return {
		width: Math.max(min, stored),
		min,
		max: MAX_WIDTH,
		resize: (next) => {
			const clamped = Math.min(MAX_WIDTH, Math.max(min, next));
			setStored(clamped);
			localStorage.setItem(key, String(clamped));
		},
	};
}
