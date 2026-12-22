import { useCallback, useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { useSpaces } from '@/spaces/context';
import { scoped } from '@/spaces/scoped';
import { stored } from '../stored';
import { Drawer } from './Drawer';
import { holder } from './holder';
import { ShellsContext } from './context';
import { APP_EVENTS } from '@/lib/events';

// The terminal drawers of the window, one per workspace that started one, kept above the pages a workspace switch remounts:
// each runs in its workspace's holder and folder, so its terminals live on while another workspace is shown. Which drawers
// are open, and whether they fill the page, is kept, so a reloaded or restarted app opens them again.
// ponytail: a removed workspace's drawer runs until the window closes.
export function Shells({ children }: { readonly children: ReactNode }): ReactElement {
	const { current, workspaces } = useSpaces();
	const [open, setOpenAll] = useState(() => stored<Record<string, boolean>>('terminal-open', {}, DEFAULT_WORKSPACE));
	useEffect(() => localStorage.setItem(scoped('terminal-open', DEFAULT_WORKSPACE), JSON.stringify(open)), [open]);
	const [started, setStarted] = useState<string[]>([]);
	const [full, setFull] = useState(() => stored('terminal-full', false, DEFAULT_WORKSPACE));
	useEffect(() => localStorage.setItem(scoped('terminal-full', DEFAULT_WORKSPACE), JSON.stringify(full)), [full]);
	useEffect(() => {
		// What a command printed is asked about in the chat, which a full drawer hides.
		const ask = (): void => setFull(false);
		window.addEventListener(APP_EVENTS.askChat, ask);
		return () => window.removeEventListener(APP_EVENTS.askChat, ask);
	}, []);
	const setOpen = useCallback(
		(next: boolean | ((open: boolean) => boolean)): void =>
			setOpenAll((all) => ({ ...all, [current]: typeof next === 'function' ? next(Boolean(all[current])) : next })),
		[current]
	);
	const start = useCallback(() => setStarted((all) => (all.includes(current) ? all : [...all, current])), [current]);
	const value = useMemo(() => ({ open: Boolean(open[current]), setOpen, start, full }), [open, current, setOpen, start, full]);

	return (
		<ShellsContext.Provider value={value}>
			{children}
			{started.map((workspace) =>
				createPortal(
					<Drawer
						workspace={workspace}
						cwd={workspaces.find((space) => space.id === workspace)?.folder}
						open={Boolean(open[workspace])}
						full={full}
						onFull={() => setFull((value) => !value)}
						onClose={() => setOpenAll((all) => ({ ...all, [workspace]: false }))}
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
