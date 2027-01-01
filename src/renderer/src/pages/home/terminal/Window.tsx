import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_WORKSPACE, type WorkspacesState } from '@shared/workspaces_types';
import { useZoom } from '@/hooks/zoom';
import { active } from '@/spaces/active';
import { Drawer } from './Drawer';
import { slot } from './slot';

const close = (): void => window.win.close();

// The terminal window: the drawer of its workspace alone, its list and actions in a bar under the system's title bar, which names
// the workspace. Killing the last terminal closes it.
export function TerminalWindow(): ReactElement | null {
	const { t } = useTranslation();
	useZoom();
	const [state, setState] = useState<WorkspacesState>();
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
	return (
		<div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
			<header className="flex h-10 shrink-0 items-center gap-3 pr-2 pl-3 text-sm">
				<div ref={holdTitle} className="flex min-w-0 flex-1 items-center gap-3" />
				<div ref={holdBar} className="flex shrink-0 items-center" />
			</header>
			<Drawer key={workspace} workspace={workspace} cwd={space?.folder} open onShow={() => undefined} onEmpty={close} />
		</div>
	);
}
