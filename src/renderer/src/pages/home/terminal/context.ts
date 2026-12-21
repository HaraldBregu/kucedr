import { createContext, useContext } from 'react';

interface ShellsValue {
	// Whether the current workspace's terminal drawer is open.
	readonly open: boolean;
	readonly setOpen: (open: boolean | ((open: boolean) => boolean)) => void;
	// Starts the current workspace's drawer, once its holder is shown.
	readonly start: () => void;
}

export const ShellsContext = createContext<ShellsValue>({ open: false, setOpen: () => undefined, start: () => undefined });

export function useShells(): ShellsValue {
	return useContext(ShellsContext);
}
