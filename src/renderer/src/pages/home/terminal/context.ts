import { createContext, useContext } from 'react';

interface ShellsValue {
	// Whether the current workspace's terminal drawer is open.
	readonly open: boolean;
	readonly setOpen: (open: boolean | ((open: boolean) => boolean)) => void;
	// Starts the current workspace's drawer, once its holder is shown.
	readonly start: () => void;
	// Goes to the current workspace's drawer, on the terminal last shown in it, or a first one.
	readonly show: () => void;
}

export const ShellsContext = createContext<ShellsValue>({ open: false, setOpen: () => undefined, start: () => undefined, show: () => undefined });

export function useShells(): ShellsValue {
	return useContext(ShellsContext);
}
