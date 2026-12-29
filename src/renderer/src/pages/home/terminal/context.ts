import { createContext, useContext } from 'react';

interface ShellsValue {
	// Whether the current workspace's terminal drawer is open.
	readonly open: boolean;
	readonly setOpen: (open: boolean | ((open: boolean) => boolean)) => void;
	// Starts the current workspace's drawer, once its holder is shown or it has terminals to list.
	readonly start: () => void;
	// Opens the current workspace's drawer on a new terminal.
	readonly add: () => void;
}

export const ShellsContext = createContext<ShellsValue>({ open: false, setOpen: () => undefined, start: () => undefined, add: () => undefined });

export function useShells(): ShellsValue {
	return useContext(ShellsContext);
}
