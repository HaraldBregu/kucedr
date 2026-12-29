import { createContext, useContext } from 'react';

interface ShellsValue {
	// Whether the current workspace's terminal drawer is open.
	readonly open: boolean;
	readonly setOpen: (open: boolean | ((open: boolean) => boolean)) => void;
	// Starts the current workspace's drawer, once its holder is shown or it has terminals to list.
	readonly start: () => void;
	// Opens the current workspace's drawer on a new terminal.
	readonly add: () => void;
	// Opens the menu of the current workspace's terminals at the pointer.
	readonly menu: () => void;
}

export const ShellsContext = createContext<ShellsValue>({ open: false, setOpen: () => undefined, start: () => undefined, add: () => undefined, menu: () => undefined });

export function useShells(): ShellsValue {
	return useContext(ShellsContext);
}
