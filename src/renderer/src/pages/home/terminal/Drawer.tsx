import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { Columns2, Maximize2, Minimize2, Plus, SquareTerminal, Trash2, X } from 'lucide-react';
import { Group, Panel, Separator, useDefaultLayout } from 'react-resizable-panels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { IS_MAC } from '@/lib/platform';
import { cn } from '@/lib/utils';
import { scoped } from '@/spaces/scoped';
import { stored } from '../stored';
import { frames } from './frames';
import { layout, type Layout } from './layout';
import { shown } from './live';
import { Terminal } from './Terminal';

interface Saved {
	readonly groups: string[];
	readonly active: string;
	readonly names: Record<string, number>;
	readonly layouts: Record<string, Layout>;
	readonly titles?: Record<string, string>;
}

// The home chat's terminal drawer, laid out as in VS Code: the shown terminal, and at its right the list of terminals, a
// terminal's split panes bracketed together, each with its Split and Kill, and Rename, Split, Unsplit and Kill on a right
// click. Each terminal is a shell in cwd; those not shown keep running, and a pane moved out by Unsplit keeps its shell.
// Killing the last one calls onEmpty. The terminals, their panes and names are kept for the workspace, so a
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
	const [titles, setTitles] = useState<Record<string, string>>(saved?.titles ?? {});
	// The pane last clicked in the list or focused in its terminal, which the list marks.
	const [selected, setSelected] = useState<string>();
	// The pane being renamed in place.
	const [renaming, setRenaming] = useState<string>();
	useEffect(() => {
		const kept = Object.fromEntries(groups.flatMap((group) => (layouts[group] ? [[group, layouts[group]]] : [])));
		localStorage.setItem(scoped('terminal-drawer', workspace), JSON.stringify({ groups, active, names, layouts: kept, titles }));
	}, [workspace, groups, active, names, layouts, titles]);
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
		setSelected(id);
	};
	const marked = selected && (panes[active] ?? [active]).includes(selected) ? selected : active;
	// Ends panes' shells; a pane taken from the page otherwise leaves its shell running.
	const end = (ids: string[]): void => ids.forEach((id) => shown.get(id)?.close(true));
	const close = (group: string): void => {
		end(panes[group] ?? [group]);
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
		if ((panes[group] ?? [group]).length < 2) return close(group);
		end([id]);
		changes.current[group]?.(id);
	};
	// Moves a pane out of its terminal into one of its own, after it; the terminal's first pane keeps the terminal, the rest
	// moving out together.
	const unsplit = (group: string, id: string): void => {
		const rest = layout(layouts[group] ?? group, id);
		if (rest === undefined) return;
		const moving = id === group ? frames(rest).map((frame) => frame.id) : [id];
		const key = moving[0];
		for (const pane of moving) changes.current[group]?.(pane);
		setLayouts((current) => ({ ...current, [key]: id === group ? rest : id }));
		setGroups((current) => current.flatMap((item) => (item === group ? [item, key] : [item])));
		setActive(id);
		setSelected(id);
		setFocusing({ id });
	};
	const menu = (group: string, id: string): void => {
		void window.win
			.showContextMenu([
				{ id: 'rename', label: 'Rename' },
				{ id: 'split', label: 'Split' },
				...((panes[group] ?? [group]).length > 1 ? [{ id: 'unsplit', label: 'Unsplit' }] : []),
				{ type: 'separator' as const },
				{ id: 'kill', label: 'Kill Terminal' },
			])
			.then((action) => {
				if (action === 'rename') setRenaming(id);
				if (action === 'split') split(group, id);
				if (action === 'unsplit') unsplit(group, id);
				if (action === 'kill') kill(group, id);
			});
	};

	return (
		<Group orientation="horizontal" defaultLayout={listLayout.defaultLayout} onLayoutChanged={listLayout.onLayoutChanged}>
			<Panel id="terminal-panes" minSize={200} className="flex min-h-0 min-w-0">
			{groups.map((group) => (
				<div
					key={group}
					className={cn('flex min-h-0 min-w-0 flex-1 flex-col', group !== active && 'hidden')}
					onFocus={(event) => {
						const pane = (event.target as HTMLElement).closest('[data-pane]')?.getAttribute('data-pane');
						if (pane) setSelected(pane);
					}}
				>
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
					<Button type="button" variant="ghost" size="icon-xs" title="New Terminal" aria-label="New Terminal" className="text-muted-foreground hover:bg-accent hover:text-foreground dark:hover:bg-accent" onClick={add}>
						<Plus />
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="icon-xs"
						title={full ? 'Restore Panel Size' : 'Maximize Panel Size'}
						aria-label={full ? 'Restore Panel Size' : 'Maximize Panel Size'}
						aria-pressed={full}
						className="text-muted-foreground hover:bg-accent hover:text-foreground dark:hover:bg-accent"
						onClick={onFull}
					>
						{full ? <Minimize2 /> : <Maximize2 />}
					</Button>
					<Button type="button" variant="ghost" size="icon-xs" title="Hide Panel" aria-label="Hide Panel" className="text-muted-foreground hover:bg-accent hover:text-foreground dark:hover:bg-accent" onClick={onClose}>
						<X />
					</Button>
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto px-1 pb-1">
					{groups.map((group) =>
						(panes[group] ?? [group]).map((id, index, ids) => (
							<div
								key={id}
								className={cn(
									'group/row relative flex h-[22px] items-center gap-1 pr-1 text-[13px] text-sidebar-foreground/50 hover:text-sidebar-foreground',
									id === marked &&
										'font-medium text-sidebar-foreground before:absolute before:inset-y-1 before:left-0 before:w-0.5 before:rounded-full before:bg-sidebar-foreground'
								)}
								onMouseDown={(event) => event.button === 1 && event.preventDefault()}
								onAuxClick={(event) => event.button === 1 && kill(group, id)}
								onContextMenu={(event) => {
									event.preventDefault();
									menu(group, id);
								}}
							>
								{renaming === id ? (
									<Input
										autoFocus
										maxLength={64}
										defaultValue={titles[id] ?? `Terminal ${names[id] ?? ''}`}
										aria-label="Rename"
										className="h-5 min-w-0 flex-1 border-0 bg-transparent px-1.5 text-[13px] shadow-none outline-none focus-visible:outline-none! ring-0 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
										onKeyDown={(event) => {
											if (event.key === 'Enter') event.currentTarget.blur();
											if (event.key === 'Escape') {
												event.currentTarget.value = titles[id] ?? `Terminal ${names[id] ?? ''}`;
												event.currentTarget.blur();
											}
										}}
										onBlur={(event) => {
											const next = event.currentTarget.value.trim();
											setRenaming(undefined);
											setTitles((current) => {
												const { [id]: _previous, ...others } = current;
												return next && next !== `Terminal ${names[id] ?? ''}` ? { ...others, [id]: next } : others;
											});
										}}
									/>
								) : (
								<button
									type="button"
									className="flex min-w-0 flex-1 items-center gap-1 pl-1.5 text-left"
									onClick={() => {
										setActive(group);
										setSelected(id);
										setFocusing({ id });
									}}
								>
									{ids.length > 1 && (
										<span className="w-3 shrink-0 font-mono text-xs opacity-60">{index === 0 ? '┌' : index === ids.length - 1 ? '└' : '├'}</span>
									)}
									<SquareTerminal className="size-3.5 shrink-0" strokeWidth={1.6} />
									<span className="truncate">{titles[id] ?? `Terminal ${names[id] ?? ''}`}</span>
								</button>
								)}
								<div className="flex items-center opacity-0 group-hover/row:opacity-100 focus-within:opacity-100">
									<Tooltip>
										<TooltipTrigger
											render={
												<Button type="button" variant="ghost" size="icon-xs" aria-label="Split Terminal" className="size-5 text-muted-foreground hover:bg-accent hover:text-foreground dark:hover:bg-accent" onClick={() => split(group, id)}>
													<Columns2 />
												</Button>
											}
										/>
										<TooltipContent side="bottom">Split ({IS_MAC ? '⌘D' : 'Ctrl+Shift+E'})</TooltipContent>
									</Tooltip>
									<Tooltip>
										<TooltipTrigger
											render={
												<Button type="button" variant="ghost" size="icon-xs" aria-label="Kill Terminal" className="size-5 text-muted-foreground hover:bg-accent hover:text-foreground dark:hover:bg-accent" onClick={() => kill(group, id)}>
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
