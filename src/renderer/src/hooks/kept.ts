import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { scoped } from '@/spaces/scoped';

// State a reload of the window keeps for the workspace, until the window closes.
export function useKept<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
	const [name] = useState(() => scoped(key));
	const [value, setValue] = useState<T>(() => {
		const saved = sessionStorage.getItem(name);
		return saved === null ? initial : (JSON.parse(saved) as T);
	});
	useEffect(() => {
		if (value === undefined) sessionStorage.removeItem(name);
		else sessionStorage.setItem(name, JSON.stringify(value));
	}, [name, value]);
	return [value, setValue];
}
