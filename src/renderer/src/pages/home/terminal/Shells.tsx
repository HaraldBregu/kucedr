import { useCallback, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSpaces } from '@/spaces/context';
import { Drawer } from './Drawer';
import { holder } from './holder';
import { ShellsContext } from './context';

// The terminal drawers of the window, one per workspace that started one, kept above the pages a workspace switch remounts:
// each runs in its workspace's holder and folder, so its terminals live on while another workspace is shown.
// ponytail: a removed workspace's drawer runs until the window closes.
export function Shells({ children }: { readonly children: ReactNode }): ReactElement {
	const { current, workspaces } = useSpaces();
	const [open, setOpenAll] = useState<Record<string, boolean>>({});
	const [started, setStarted] = useState<string[]>([]);
	const setOpen = useCallback(
		(next: boolean | ((open: boolean) => boolean)): void =>
			setOpenAll((all) => ({ ...all, [current]: typeof next === 'function' ? next(Boolean(all[current])) : next })),
		[current]
	);
	const start = useCallback(() => setStarted((all) => (all.includes(current) ? all : [...all, current])), [current]);
	const value = useMemo(() => ({ open: Boolean(open[current]), setOpen, start }), [open, current, setOpen, start]);

	return (
		<ShellsContext.Provider value={value}>
			{children}
			{started.map((workspace) =>
				createPortal(
					<Drawer
						cwd={workspaces.find((space) => space.id === workspace)?.folder}
						onEmpty={() => {
							setOpenAll((all) => ({ ...all, [workspace]: false }));
							setStarted((all) => all.filter((id) => id !== workspace));
						}}
					/>,
					holder(workspace),
					workspace
				)
			)}
		</ShellsContext.Provider>
	);
}
