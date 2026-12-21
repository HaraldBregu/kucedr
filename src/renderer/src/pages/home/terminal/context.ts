import { createContext, useContext } from 'react';

interface ShellsValue {
	// Whether the current workspace's terminal drawer is open.
	readonly open: boolean;
	readonly setOpen: (open: boolean | ((open: boolean) => boolean)) => void;
	// Starts the current workspace's drawer, once its holder is shown.
	readonly start: () => void;
	// Whether the drawer fills the page, the chat and sidebars hidden.
	readonly full: boolean;
}

export const ShellsContext = createContext<ShellsValue>({ open: false, setOpen: () => undefined, start: () => undefined, full: false });

export function useShells(): ShellsValue {
	return useContext(ShellsContext);
}
