import { useState } from 'react';

const KEY = 'model-favorites';

// The models the user starred, as the values of the model lists, shared by every list of the app and read anew when one opens.
export function useFavorites(): {
	readonly favorites: readonly string[];
	readonly reload: () => void;
	readonly toggle: (value: string) => void;
} {
	const [favorites, setFavorites] = useState<readonly string[]>([]);
	return {
		favorites,
		reload: () => {
			try {
				const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
				setFavorites(Array.isArray(saved) ? saved : []);
			} catch {
				setFavorites([]);
			}
		},
		toggle: (value) => {
			const next = favorites.includes(value) ? favorites.filter((item) => item !== value) : [...favorites, value];
			localStorage.setItem(KEY, JSON.stringify(next));
			setFavorites(next);
		},
	};
}
