import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { useSpaces } from '@/spaces/context';
import { scoped } from '@/spaces/scoped';
import { stored } from '../stored';
import { Drawer } from './Drawer';
import { holder } from './holder';
import { ShellsContext } from './context';
import { isChatPath } from '@/chat/path';
import { placeOf } from '@/chat/place';
import { APP_EVENTS } from '@/lib/events';

// The terminal drawers of the window, one per workspace that started one, kept above the pages a workspace switch remounts:
// each runs in its workspace's holder and folder, so its terminals live on while another workspace is shown. Which drawers
// are open is kept, so a reloaded or restarted app opens them again. A deleted workspace's drawer goes with it.
export function Shells({ children }: { readonly children: ReactNode }): ReactElement {
	const { current, workspaces } = useSpaces();
	const navigate = useNavigate();
	const location = useLocation();
	const { pathname, state } = location;
	const place = placeOf(location);
	// A second window starts at no page of its own, on the chat, while the terminal another one shows stays kept as open.
	const [open, setOpenAll] = useState(() => (pathname === '/' ? {} : stored<Record<string, boolean>>('terminal-open', {}, DEFAULT_WORKSPACE)));
	const saved = useRef(open);
	useEffect(() => {
		const changed = Object.entries(open).filter(([id, shown]) => shown !== Boolean(saved.current[id]));
		saved.current = open;
		if (changed.length)
			localStorage.setItem(
				scoped('terminal-open', DEFAULT_WORKSPACE),
				JSON.stringify({ ...stored<Record<string, boolean>>('terminal-open', {}, DEFAULT_WORKSPACE), ...Object.fromEntries(changed) })
			);
	}, [open]);
	const [started, setStarted] = useState<string[]>([]);
	const setOpen = useCallback(
		(next: boolean | ((open: boolean) => boolean)): void =>
			setOpenAll((all) => ({ ...all, [current]: typeof next === 'function' ? next(Boolean(all[current])) : next })),
		[current]
	);
	// A navigation that asks for the terminal shows it; any other, to a chat or another page, gives the chat back, also in the
	// workspace it goes on to, when it names one. Settings opens over the page and leaves it as it is.
	const navigated = useRef(place);
	useEffect(() => {
		if (navigated.current === place || pathname.startsWith('/settings')) return;
		navigated.current = place;
		const { terminal = false, workspace } = (state ?? {}) as { terminal?: boolean; workspace?: string };
		setOpenAll((all) => ({ ...all, [current]: terminal, ...(workspace ? { [workspace]: false } : {}) }));
	}, [place, pathname, state, current]);
	useEffect(() => {
		// What is asked for in the chat, such as its prompt or what a command printed, is hidden by the drawer.
		const events = [APP_EVENTS.askChat, APP_EVENTS.dictate, APP_EVENTS.focusChatInput, APP_EVENTS.showChat];
		const close = (): void => setOpen(false);
		for (const event of events) window.addEventListener(event, close);
		return () => {
			for (const event of events) window.removeEventListener(event, close);
		};
	}, [setOpen]);
	// The drawer fills the chat page in the chat's place, which a navigation asking for it brings it to.
	const show = useCallback(() => navigate(isChatPath(pathname) ? pathname : '/home', { state: { terminal: true } }), [navigate, pathname]);
	const start = useCallback(() => setStarted((all) => (all.includes(current) ? all : [...all, current])), [current]);
	const value = useMemo(() => ({ open: Boolean(open[current]), setOpen, start, show }), [open, current, setOpen, start, show]);

	return (
		<ShellsContext.Provider value={value}>
			{children}
			{started.filter((id) => id === DEFAULT_WORKSPACE || workspaces.some((space) => space.id === id)).map((workspace) =>
				createPortal(
					<Drawer
						workspace={workspace}
						cwd={workspaces.find((space) => space.id === workspace)?.folder}
						open={Boolean(open[workspace])}
						onShow={show}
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
