import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

// State a reload of the window keeps, until the window closes.
export function useKept<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
	const [value, setValue] = useState<T>(() => {
		const saved = sessionStorage.getItem(key);
		return saved === null ? initial : (JSON.parse(saved) as T);
	});
	useEffect(() => {
		if (value === undefined) sessionStorage.removeItem(key);
		else sessionStorage.setItem(key, JSON.stringify(value));
	}, [key, value]);
	return [value, setValue];
}
