import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactElement } from 'react';
import { ChevronDown, Ellipsis, Maximize2, Minimize2, Plus, X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Group, Panel, Separator, useDefaultLayout } from 'react-resizable-panels';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { cn } from '@/lib/utils';
import { scoped } from '@/spaces/scoped';
import { choose } from '../browser/choose';
import { stored } from '../stored';
import { accelerator } from './accelerator';
import { frames } from './frames';
import type { Command } from './keys';
import { layout, type Layout } from './layout';
import { shown, watchers } from './live';
import { move } from './move';
import { named } from './named';
import { Row, type Last } from './Row';
import { Terminal } from './Terminal';

interface Saved {
	readonly groups: string[];
	readonly active: string;
	readonly layouts: Record<string, Layout>;
	readonly titles?: Record<string, string>;
}

// The home chat's terminal drawer, laid out as in VS Code: the shown terminal, and at its right the list of terminals, a
// terminal's split panes bracketed together, each with its Split and Kill, and more on a right click. Each terminal is a shell in
// cwd, the user's own or one picked with the arrow beside New; those not shown keep running, and a pane moved out by Unsplit
// keeps its shell. Killing the last one calls onEmpty. The terminals, their panes and names are kept for the workspace, so a
// reloaded window, or the app started again, lays them out again and shows the shells, which ran on; after a restart of the
// computer they start anew, each on its shell and in the folder it was in.
// ponytail: a terminal not shown since a reload is not listened to, so its row says what it was before.
export function Drawer({
	workspace,
	cwd,
	open,
	full,
	onFull,
	onClose,
	onEmpty,
}: {
	readonly workspace: string;
	readonly cwd?: string;
	// Whether the drawer shows in its workspace, which gives it the focus.
	readonly open: boolean;
	// Whether the drawer fills the page; onFull switches it.
	readonly full: boolean;
	readonly onFull: () => void;
	// Hides the drawer, its terminals running on.
	readonly onClose: () => void;
	readonly onEmpty: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const { confirm, dialog } = useConfirmation();
	const [saved] = useState(() => stored<Saved | null>('terminal-drawer', null, workspace));
	const [groups, setGroups] = useState<string[]>(() => (saved?.groups.length ? saved.groups : [crypto.randomUUID()]));
	const [activated, setActive] = useState(saved?.active);
	const active = activated && groups.includes(activated) ? activated : groups[0];
	const [panes, setPanes] = useState<Record<string, string[]>>({});
	const [layouts, setLayouts] = useState<Record<string, Layout>>(saved?.layouts ?? {});
	const listLayout = useDefaultLayout({ id: 'terminal-list', onlySaveAfterUserInteractions: true, panelIds: ['terminal-panes', 'terminal-list'] });
	// The names the user gave.
	const [titles, setTitles] = useState<Record<string, string>>(saved?.titles ?? {});
	const [last] = useState(() => new Map(Object.entries(stored<Record<string, Last>>('terminal-last', {}, workspace))));
	// The pane last clicked in the list or focused in its terminal, which the list marks.
	const [selected, setSelected] = useState<string>();
	// The pane being renamed in place.
	const [renaming, setRenaming] = useState<string>();
	const kept = groups.flatMap((group) => panes[group] ?? frames(layouts[group] ?? group).map(({ id }) => id));
	const ids = kept.join();
	useEffect(() => {
		const known = Object.fromEntries(groups.flatMap((group) => (layouts[group] ? [[group, layouts[group]]] : [])));
		localStorage.setItem(scoped('terminal-drawer', workspace), JSON.stringify({ groups, active, layouts: known, titles }));
	}, [workspace, groups, active, layouts, titles]);
	useEffect(() => {
		const keep = (): void => {
			for (const id of ids.split(',')) {
				const live = shown.get(id);
				if (!live?.shell || live.ended) continue;
				const { current } = live.track;
				// Of a command the name of its program alone, as what it was given can be a secret; a title can tell it too.
				last.set(id, { name: (current?.output && named(current.text)) || live.shell, running: Boolean(current?.output), folder: live.folder(), shell: live.shell });
			}
			localStorage.setItem(scoped('terminal-last', workspace), JSON.stringify(Object.fromEntries([...last].filter(([id]) => ids.includes(id)))));
		};
		watchers.add(keep);
		return () => {
			watchers.delete(keep);
		};
	}, [workspace, ids, last]);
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
		setPanes((current) => (current[group]?.join() === ids.join() ? current : { ...current, [group]: ids }));
	}, []);
	const pick = (group: string, id = (panes[group] ?? [group])[0], focus = true): void => {
		setActive(group);
		setSelected(id);
		if (focus) setFocusing({ id });
	};
	const add = (shell?: string): void => {
		const id = crypto.randomUUID();
		if (shell) last.set(id, { shell });
		setGroups((current) => [...current, id]);
		pick(id, id);
	};
	const marked = selected && (panes[active] ?? [active]).includes(selected) ? selected : active;
	const enter = useEffectEvent(() => shown.get(marked)?.focus());
	useEffect(() => {
		if (open) enter();
	}, [open]);
	// Whether panes can be ended: nothing runs in them, or the user says so.
	const sure = async (targets: string[]): Promise<boolean> => {
		const running = targets.flatMap((id) => {
			const live = shown.get(id);
			const { name, running } = last.get(id) ?? {};
			if (!live?.shell && !live?.ended) return name && running ? [name] : [];
			const { current } = live.track;
			return current?.output && !live.ended ? [current.text.split('\n')[0]] : [];
		});
		if (!running.length) return true;
		// The question gives the focus back to what had it, which is not to be the button that kills.
		shown.get(marked)?.focus();
		return confirm({
			title: t('terminal.killTitle', 'Kill the terminal?'),
			description: t('terminal.killDescription', { command: running.join(', '), defaultValue: 'Still running: {{command}}' }),
			confirmLabel: t('terminal.kill', 'Kill Terminal'),
		});
	};
	// Ends panes' shells; a pane taken from the page otherwise leaves its shell running.
	const end = (targets: string[]): void => targets.forEach((id) => shown.get(id)?.close(true));
	const empty = useEffectEvent(onEmpty);
	useEffect(() => {
		if (!groups.length) empty();
	}, [groups]);
	// focus: whether the terminal shown next takes the focus, as this one had it or was picked in the list.
	const kill = async (group: string, id: string, focus = true): Promise<void> => {
		if (!(await sure([id]))) return;
		end([id]);
		const rest = (panes[group] ?? [group]).filter((pane) => pane !== id);
		if (rest.length) changes.current[group]?.(id);
		else setGroups((current) => current.filter((other) => other !== group));
		const left = groups.filter((other) => other !== group);
		if (group !== active) pick(active, marked, focus);
		else if (rest.length) pick(group, marked === id ? rest[0] : marked, focus);
		else if (left.length) pick(left[Math.max(0, groups.indexOf(group) - 1)], undefined, focus);
	};
	const killAll = async (): Promise<void> => {
		if (!(await sure(kept))) return;
		end(kept);
		setGroups([]);
	};
	const split = (group: string, id: string): void => {
		setActive(group);
		changes.current[group]?.(id, false);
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
		pick(id, id);
	};
	const act = (group: string, id: string, command: Command): boolean => {
		const step = command === 'nextTerminal' ? 1 : command === 'previousTerminal' ? -1 : 0;
		if (step && groups.length < 2) return false;
		if (step) pick(groups[(groups.indexOf(group) + step + groups.length) % groups.length]);
		else if (command === 'new') add();
		else if (command === 'close') void kill(group, id, Boolean(document.activeElement?.closest(`[data-pane="${id}"]`)));
		else if (command === 'maximize') onFull();
		else return false;
		return true;
	};
	const menu = (group: string, id: string): void =>
		void choose([
			{ label: t('common.rename', 'Rename'), run: () => setRenaming(id) },
			{ label: t('terminal.split', 'Split Terminal'), accelerator: accelerator('splitRight'), run: () => split(group, id) },
			...((panes[group] ?? [group]).length > 1 ? [{ label: t('terminal.unsplit', 'Unsplit Terminal'), run: () => unsplit(group, id) }] : []),
			'separator',
			{ label: t('terminal.kill', 'Kill Terminal'), accelerator: accelerator('close'), run: () => kill(group, id) },
		]).catch(() => undefined);
	const more = (): void => {
		const live = shown.get(marked);
		const run = (command: Command) => () => void live?.run(command);
		void choose([
			{ label: t('terminal.find', 'Find'), accelerator: accelerator('find'), run: run('find') },
			{ label: t('terminal.recent', 'Recent Commands'), accelerator: accelerator('recent'), run: run('recent') },
			{ label: t('terminal.clear', 'Clear'), accelerator: accelerator('clear'), run: run('clear') },
			'separator',
			{ label: t('terminal.splitRight', 'Split Right'), accelerator: accelerator('splitRight'), run: run('splitRight') },
			{ label: t('terminal.splitDown', 'Split Down'), accelerator: accelerator('splitDown'), run: run('splitDown') },
			'separator',
			{ label: t('terminal.killAll', 'Kill All Terminals'), run: killAll },
		]).catch(() => undefined);
	};
	const shells = (): void =>
		void window.terminalAPI
			.shells()
			.then((names) => choose(names.map((name) => ({ label: name, run: () => add(name) }))))
			.catch(() => undefined);
	const small = 'text-muted-foreground hover:bg-accent hover:text-foreground dark:hover:bg-accent';
	const size = full ? t('terminal.restoreSize', 'Restore Panel Size') : t('terminal.maximizeSize', 'Maximize Panel Size');

	return (
		<Group orientation="horizontal" defaultLayout={listLayout.defaultLayout} onLayoutChanged={listLayout.onLayoutChanged}>
			<Panel id="terminal-panes" minSize={200} className="flex min-h-0 min-w-0">
				{dialog}
				{groups.map((group) => (
					<div
						key={group}
						className={cn('flex min-h-0 min-w-0 flex-1 flex-col', group !== active && 'hidden')}
						onFocus={(event) => {
							const pane = (event.target as HTMLElement).closest('[data-pane]')?.getAttribute('data-pane');
							if (pane) setSelected(pane);
						}}
					>
						<Terminal
							session={group}
							cwd={cwd}
							saved={layouts[group]}
							marked={group === active ? marked : undefined}
							first={(id) => last.get(id)}
							onPanes={(ids, change, layout) => report(group, ids, change, layout)}
							onAct={(id, command) => act(group, id, command)}
						/>
					</div>
				))}
			</Panel>
			<Separator
				aria-label={t('terminal.resizeList', 'Resize terminal list')}
				className="relative w-px shrink-0 bg-border outline-none after:absolute after:inset-y-0 after:-left-1 after:w-2 hover:bg-ring focus-visible:bg-ring"
			/>
			<Panel id="terminal-list" defaultSize={208} minSize={120} maxSize={480} className="flex min-h-0 min-w-0 flex-col bg-background text-foreground select-none">
				<div className="flex items-center justify-end p-1" onMouseDown={(event) => document.activeElement?.closest('[data-pane]') && event.preventDefault()}>
					<Button type="button" variant="ghost" size="icon-xs" aria-label={t('terminal.new', 'New Terminal')} className={small} onClick={() => add()}>
						<Plus />
					</Button>
					<Button type="button" variant="ghost" size="icon-xs" aria-label={t('terminal.newWith', 'New Terminal on Another Shell')} className={cn(small, 'w-4')} onClick={shells}>
						<ChevronDown />
					</Button>
					<Button type="button" variant="ghost" size="icon-xs" aria-label={t('terminal.more', 'More Actions')} className={small} onClick={more}>
						<Ellipsis />
					</Button>
					<Button type="button" variant="ghost" size="icon-xs" aria-label={size} aria-pressed={full} className={small} onClick={onFull}>
						{full ? <Minimize2 /> : <Maximize2 />}
					</Button>
					<Button type="button" variant="ghost" size="icon-xs" aria-label={t('terminal.hide', 'Hide Panel')} className={small} onClick={onClose}>
						<X />
					</Button>
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto px-1 pb-1" onDoubleClick={(event) => event.target === event.currentTarget && add()}>
					{groups.map((group) =>
						(panes[group] ?? [group]).map((id, index, all) => (
							<Row
								key={id}
								id={id}
								group={group}
								branch={all.length < 2 ? undefined : index === 0 ? '┌' : index === all.length - 1 ? '└' : '├'}
								marked={id === marked}
								title={titles[id]}
								last={last.get(id)}
								cwd={cwd}
								renaming={renaming === id}
								// The keys that end a rename go back to the terminal shown.
								onPick={() => (renaming === id ? pick(active, marked) : pick(group, id))}
								onRename={() => setRenaming(id)}
								onRenamed={(name) => {
									setRenaming(undefined);
									setTitles(({ [id]: _previous, ...others }) => (name ? { ...others, [id]: name } : others));
								}}
								onSplit={() => split(group, id)}
								onKill={() => void kill(group, id)}
								onMenu={() => menu(group, id)}
								onMove={(dragged) => setGroups((current) => move(current, dragged, group))}
							/>
						))
					)}
				</div>
			</Panel>
		</Group>
	);
}
