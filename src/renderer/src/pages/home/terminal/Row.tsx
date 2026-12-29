import { useState, type ReactElement } from 'react';
import { Columns2, SquareTerminal, Trash2 } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { label } from './label';
import { Status } from './Status';
import { useShown } from './useShown';

const rowDrag = 'application/x-kucedr-terminal';

// What is kept of a terminal for the next start: what it was called, whether that was a command at work, the folder it was in and
// its shell.
export interface Last {
	readonly name?: string;
	readonly running?: boolean;
	readonly folder?: string;
	readonly shell?: string;
}

// A terminal in the drawer's list: the name the user gave it, else what runs in it, with its folder when that is not the
// workspace's, how it is, and on hover its Split and Kill. It drags onto another to take its place.
export function Row({
	id,
	group,
	branch,
	marked,
	title,
	last,
	cwd,
	renaming,
	onPick,
	onRename,
	onRenamed,
	onSplit,
	onKill,
	onMenu,
	onMove,
}: {
	readonly id: string;
	readonly group: string;
	// How it hangs on the terminals split with it.
	readonly branch?: '┌' | '├' | '└';
	readonly marked: boolean;
	readonly title?: string;
	readonly last?: Last;
	readonly cwd?: string;
	readonly renaming: boolean;
	readonly onPick: () => void;
	readonly onRename: () => void;
	// The name given, empty for none.
	readonly onRenamed: (name: string) => void;
	readonly onSplit: () => void;
	readonly onKill: () => void;
	readonly onMenu: () => void;
	readonly onMove: (group: string) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [over, setOver] = useState(false);
	const live = useShown(id);
	const name = title ?? (live && label(live)) ?? last?.name ?? t('terminal.title', 'Terminal');
	const folder = live?.shell ? live.folder() : last?.folder;
	const place = live?.track.remote ?? (folder && folder !== cwd ? (folder.split(/[\\/]/).findLast(Boolean) ?? folder) : undefined);
	const small = 'size-5 text-muted-foreground hover:bg-accent hover:text-foreground dark:hover:bg-accent';

	return (
		<div
			draggable={!renaming}
			className={cn(
				'group/row relative flex h-[22px] items-center gap-1 pr-1 text-[13px] text-sidebar-foreground/50 hover:text-sidebar-foreground',
				marked && 'font-medium text-sidebar-foreground before:absolute before:inset-y-1 before:left-0 before:w-0.5 before:rounded-full before:bg-sidebar-foreground',
				over && 'after:absolute after:inset-x-1 after:-top-px after:h-0.5 after:rounded-full after:bg-ring'
			)}
			onMouseDown={(event) => event.button === 1 && event.preventDefault()}
			onAuxClick={(event) => event.button === 1 && onKill()}
			onContextMenu={(event) => {
				event.preventDefault();
				onMenu();
			}}
			onDragStart={(event) => {
				event.dataTransfer.setData(rowDrag, group);
				event.dataTransfer.effectAllowed = 'move';
			}}
			onDragOver={(event) => {
				if (!event.dataTransfer.types.includes(rowDrag)) return;
				event.preventDefault();
				setOver(true);
			}}
			onDragLeave={() => setOver(false)}
			onDrop={(event) => {
				setOver(false);
				const dragged = event.dataTransfer.getData(rowDrag);
				if (dragged && dragged !== group) onMove(dragged);
			}}
		>
			{renaming ? (
				<Input
					autoFocus
					maxLength={64}
					defaultValue={name}
					aria-label={t('common.rename', 'Rename')}
					className="h-5 min-w-0 flex-1 border-0 bg-transparent px-1.5 text-[13px] shadow-none outline-none focus-visible:outline-none! ring-0 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
					onFocus={(event) => event.currentTarget.select()}
					onKeyDown={(event) => {
						if (event.key === 'Escape') event.currentTarget.value = name;
						else if (event.key !== 'Enter') return;
						event.currentTarget.blur();
						onPick();
					}}
					onBlur={(event) => {
						const next = event.currentTarget.value.trim();
						onRenamed(next === name ? (title ?? '') : next);
					}}
				/>
			) : (
				<button
					type="button"
					title={[name, live?.track.remote, folder].filter(Boolean).join('\n')}
					aria-current={marked || undefined}
					className="flex min-w-0 flex-1 items-center gap-1 pl-1.5 text-left"
					onClick={onPick}
					onDoubleClick={onRename}
					onKeyDown={(event) => {
						if (event.key === 'F2') onRename();
						if (event.key === 'Delete') onKill();
					}}
				>
					{branch && <span className="w-3 shrink-0 font-code text-xs opacity-60">{branch}</span>}
					<SquareTerminal className="size-3.5 shrink-0" strokeWidth={1.6} />
					<span className="truncate">{name}</span>
					{place && <span className="min-w-0 shrink-[2] truncate text-xs font-normal opacity-60">{place}</span>}
				</button>
			)}
			{live && <Status live={live} />}
			{!renaming && (
				<div className="absolute right-1 flex items-center bg-background opacity-0 group-hover/row:opacity-100 focus-within:opacity-100">
					<Button type="button" variant="ghost" size="icon-xs" aria-label={t('terminal.split', 'Split Terminal')} className={small} onClick={onSplit}>
						<Columns2 />
					</Button>
					<Button type="button" variant="ghost" size="icon-xs" aria-label={t('terminal.kill', 'Kill Terminal')} className={small} onClick={onKill}>
						<Trash2 />
					</Button>
				</div>
			)}
		</div>
	);
}
