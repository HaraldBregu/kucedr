import { useCallback, useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { Pin } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { DEFAULT_WORKSPACE, type WorkspacesState } from '@shared/workspaces_types';
import { WindowControls } from '@/components/app/navigationbar/components/WindowControls';
import { useWindowState } from '@/components/app/navigationbar/hooks/useWindowState';
import { WorkspaceSwitcher } from '@/components/app/base/page/WorkspaceSwitcher';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useZoom } from '@/hooks/zoom';
import { IS_MAC } from '@/lib/platform';
import { cn } from '@/lib/utils';
import { active } from '@/spaces/active';
import { SpacesContext } from '@/spaces/context';
import { Drawer } from './Drawer';
import { slot } from './slot';

const close = (): void => window.win.close();
const select = (id: string): Promise<void> => window.workspaces.select(id);

// The terminal window: the drawer of a workspace alone, under a navigation bar with the workspace, which is switched for this window
// only, the drawer's list and actions, and whether the window follows the user to every desktop. Killing the last terminal closes it.
export function TerminalWindow(): ReactElement | null {
	const { t } = useTranslation();
	const { isFullScreen, isMaximized } = useWindowState();
	useZoom();
	const [state, setState] = useState<WorkspacesState>();
	const [follows, setFollows] = useState(false);
	useEffect(() => {
		const load = (): void =>
			void window.workspaces
				.list()
				.then((next) => {
					active.id = next.current;
					setState(next);
				})
				.catch(() => setState((value) => value ?? { current: DEFAULT_WORKSPACE, workspaces: [] }));
		load();
		return window.workspaces.onChanged(load);
	}, []);
	useEffect(() => {
		void window.app.getTerminalFollows().then(setFollows).catch(() => undefined);
		return window.app.onTerminalFollowsChanged(setFollows);
	}, []);
	const workspace = state?.current ?? DEFAULT_WORKSPACE;
	const space = state?.workspaces.find(({ id }) => id === workspace);
	const name = workspace === DEFAULT_WORKSPACE ? t('spaces.personal') : space?.name;
	const title = [t('terminal.title', 'Terminal'), name].filter(Boolean).join(' — ');
	useEffect(() => {
		document.title = title;
	}, [title]);
	const holdTitle = useCallback((node: HTMLDivElement | null): void => void node?.appendChild(slot(workspace, 'title')), [workspace]);
	const holdBar = useCallback((node: HTMLDivElement | null): void => void node?.appendChild(slot(workspace, 'bar')), [workspace]);

	if (!state) return null;
	const follow = t('terminal.follow', 'Show on every desktop');
	return (
		<SpacesContext.Provider value={{ ...state, select }}>
			<div className="app-translucent-window flex h-screen flex-col text-foreground">
				<header
					data-slot="navigationbar"
					className={cn('flex h-12 shrink-0 items-center gap-2 bg-background text-sm select-none', IS_MAC && !isFullScreen ? 'pl-20' : 'pl-3', IS_MAC && 'pr-3')}
					style={{ WebkitAppRegion: 'drag' } as CSSProperties}
				>
					<WorkspaceSwitcher />
					<div key={`title:${workspace}`} ref={holdTitle} className="flex min-w-0 flex-1 items-center gap-3" />
					<div key={`bar:${workspace}`} ref={holdBar} className="flex shrink-0 items-center" />
					<Tooltip>
						<TooltipTrigger
							render={
								<Button
									type="button"
									variant="ghost"
									size="icon"
									aria-label={follow}
									aria-pressed={follows}
									className={cn('size-8 shrink-0 rounded-full dark:hover:bg-accent', follows ? 'bg-accent text-accent-foreground' : 'text-muted-foreground')}
									onClick={() => void window.app.setTerminalFollows(!follows).catch(() => undefined)}
								>
									<Pin />
								</Button>
							}
						/>
						<TooltipContent side="bottom">{follow}</TooltipContent>
					</Tooltip>
					{!IS_MAC && (
						<div className="h-full shrink-0">
							<WindowControls isMaximized={isMaximized} />
						</div>
					)}
				</header>
				<div className="flex min-h-0 flex-1 bg-background">
					<Drawer key={workspace} workspace={workspace} cwd={space?.folder} open onShow={() => undefined} onEmpty={close} />
				</div>
			</div>
		</SpacesContext.Provider>
	);
}
