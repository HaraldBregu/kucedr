import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { Columns2, Maximize2, Minimize2, Plus, SquareTerminal, Trash2, X } from 'lucide-react';
import { Group, Panel, Separator, useDefaultLayout } from 'react-resizable-panels';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { IS_MAC } from '@/lib/platform';
import { cn } from '@/lib/utils';
import { scoped } from '@/spaces/scoped';
import { stored } from '../stored';
import type { Layout } from './layout';
import { shown } from './live';
import { Terminal } from './Terminal';

interface Saved {
	readonly groups: string[];
	readonly active: string;
	readonly names: Record<string, number>;
	readonly layouts: Record<string, Layout>;
}

// The home chat's terminal drawer, laid out as in VS Code: the shown terminal, and at its right the list of terminals, a
// terminal's split panes bracketed together, each with its Split and Kill. Each terminal is a shell in cwd; those not shown
// keep running. Killing the last one calls onEmpty. The terminals, their panes and names are kept for the workspace, so a
// reloaded window, or the app started again, lays them out again and shows the shells, which ran on.
// ponytail: panes are named Terminal 1, 2… in the order they opened; the shell's own title when one is wanted.
export function Drawer({
	workspace,
	cwd,
	full,
	onFull,
	onClose,
	onEmpty,
}: {
	readonly workspace: string;
	readonly cwd?: string;
	// Whether the drawer fills the page; onFull switches it.
	readonly full: boolean;
	readonly onFull: () => void;
	// Hides the drawer, its terminals running on.
	readonly onClose: () => void;
	readonly onEmpty: () => void;
}): ReactElement {
	const [saved] = useState(() => stored<Saved | null>('terminal-drawer', null, workspace));
	const [groups, setGroups] = useState<string[]>(() => (saved?.groups.length ? saved.groups : [crypto.randomUUID()]));
	const [active, setActive] = useState(saved && groups.includes(saved.active) ? saved.active : groups[0]);
	const [panes, setPanes] = useState<Record<string, string[]>>({});
	const [layouts, setLayouts] = useState<Record<string, Layout>>(saved?.layouts ?? {});
	const listLayout = useDefaultLayout({ id: 'terminal-list', onlySaveAfterUserInteractions: true, panelIds: ['terminal-panes', 'terminal-list'] });
	const [names, setNames] = useState<Record<string, number>>(saved?.names ?? {});
	useEffect(() => {
		const kept = Object.fromEntries(groups.flatMap((group) => (layouts[group] ? [[group, layouts[group]]] : [])));
		localStorage.setItem(scoped('terminal-drawer', workspace), JSON.stringify({ groups, active, names, layouts: kept }));
	}, [workspace, groups, active, names, layouts]);
	// The pane a click in the list asked for, focused once its terminal shows.
	const [focusing, setFocusing] = useState<{ readonly id: string }>();
	useEffect(() => {
		if (focusing) shown.get(focusing.id)?.focus();
	}, [focusing]);
	// Each terminal's split, or close when down is left out, of one of its panes.
	const changes = useRef<Record<string, (id: string, down?: boolean) => void>>({});
	const report = useCallback((group: string, ids: string[], change: (id: string, down?: boolean) => void, layout: Layout): void => {
		changes.current[group] = change;
		setLayouts((current) => (current[group] === layout ? current : { ...current, [group]: layout }));
		setNames((current) => {
			const added = ids.filter((id) => !(id in current));
			if (added.length === 0) return current;
			let count = Object.keys(current).length;
			return { ...current, ...Object.fromEntries(added.map((id) => [id, ++count])) };
		});
		setPanes((current) => (current[group]?.join() === ids.join() ? current : { ...current, [group]: ids }));
	}, []);
	const add = (): void => {
		const id = crypto.randomUUID();
		setGroups((current) => [...current, id]);
		setActive(id);
	};
	const close = (group: string): void => {
		const left = groups.filter((id) => id !== group);
		if (left.length === 0) {
			localStorage.removeItem(scoped('terminal-drawer', workspace));
			return onEmpty();
		}
		setGroups(left);
		if (group === active) setActive(left[Math.max(0, groups.indexOf(group) - 1)]);
	};
	const split = (group: string, id: string): void => {
		setActive(group);
		changes.current[group]?.(id, false);
	};
	const kill = (group: string, id: string): void => {
		if ((panes[group] ?? [group]).length > 1) changes.current[group]?.(id);
		else close(group);
	};

	return (
		<Group orientation="horizontal" defaultLayout={listLayout.defaultLayout} onLayoutChanged={listLayout.onLayoutChanged}>
			<Panel id="terminal-panes" minSize={200} className="flex min-h-0 min-w-0">
			{groups.map((group) => (
				<div key={group} className={cn('flex min-h-0 min-w-0 flex-1 flex-col', group !== active && 'hidden')}>
					<Terminal session={group} cwd={cwd} saved={layouts[group]} onPanes={(ids, change, layout) => report(group, ids, change, layout)} />
				</div>
			))}
			</Panel>
			<Separator
				aria-label="Resize terminal list"
				className="relative w-px shrink-0 bg-border outline-none after:absolute after:inset-y-0 after:-left-1 after:w-2 hover:bg-ring focus-visible:bg-ring"
			/>
			<Panel id="terminal-list" defaultSize={208} minSize={120} maxSize={480} className="flex min-h-0 min-w-0 flex-col bg-background text-foreground select-none">
				<div className="flex items-center justify-end p-1">
					<Button type="button" variant="ghost" size="icon-xs" title="New Terminal" aria-label="New Terminal" onClick={add}>
						<Plus />
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="icon-xs"
						title={full ? 'Restore Panel Size' : 'Maximize Panel Size'}
						aria-label={full ? 'Restore Panel Size' : 'Maximize Panel Size'}
						aria-pressed={full}
						onClick={onFull}
					>
						{full ? <Minimize2 /> : <Maximize2 />}
					</Button>
					<Button type="button" variant="ghost" size="icon-xs" title="Hide Panel" aria-label="Hide Panel" onClick={onClose}>
						<X />
					</Button>
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto px-1 pb-1">
					{groups.map((group) =>
						(panes[group] ?? [group]).map((id, index, ids) => (
							<div
								key={id}
								className={cn(
									'group/row flex h-[22px] items-center gap-1 pr-1 text-[13px] text-sidebar-foreground/70 hover:text-sidebar-foreground',
									group === active && 'font-medium text-sidebar-foreground'
								)}
								onMouseDown={(event) => event.button === 1 && event.preventDefault()}
								onAuxClick={(event) => event.button === 1 && kill(group, id)}
							>
								<button
									type="button"
									className="flex min-w-0 flex-1 items-center gap-1 pl-1.5 text-left"
									onClick={() => {
										setActive(group);
										setFocusing({ id });
									}}
								>
									{ids.length > 1 && (
										<span className="w-3 shrink-0 font-mono text-xs opacity-60">{index === 0 ? '┌' : index === ids.length - 1 ? '└' : '├'}</span>
									)}
									<SquareTerminal className="size-3.5 shrink-0" strokeWidth={1.6} />
									<span className="truncate">Terminal {names[id] ?? ''}</span>
								</button>
								<div className="flex items-center opacity-0 group-hover/row:opacity-100 focus-within:opacity-100">
									<Tooltip>
										<TooltipTrigger
											render={
												<Button type="button" variant="ghost" size="icon-xs" aria-label="Split Terminal" className="size-5" onClick={() => split(group, id)}>
													<Columns2 />
												</Button>
											}
										/>
										<TooltipContent side="bottom">Split ({IS_MAC ? '⌘D' : 'Ctrl+Shift+E'})</TooltipContent>
									</Tooltip>
									<Tooltip>
										<TooltipTrigger
											render={
												<Button type="button" variant="ghost" size="icon-xs" aria-label="Kill Terminal" className="size-5" onClick={() => kill(group, id)}>
													<Trash2 />
												</Button>
											}
										/>
										<TooltipContent side="bottom">Kill Terminal</TooltipContent>
									</Tooltip>
								</div>
							</div>
						))
					)}
				</div>
			</Panel>
		</Group>
	);
}
