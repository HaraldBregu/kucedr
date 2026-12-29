import { useState, type ReactElement } from 'react';
import { SquareTerminal } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { SPLIT_ITEM_ACTIVE_CLASS, SPLIT_ITEM_CLASS } from '@/components/app/base/page';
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

// A terminal in the home sidebar's list: the name the user gave it, else what runs in it, with its folder when that is not the
// workspace's, and how it is. It drags onto another to take its place.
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

	return (
		<li
			draggable={!renaming}
			className={cn('relative flex min-w-0', over && 'after:absolute after:inset-x-1 after:-top-0.5 after:h-0.5 after:rounded-full after:bg-ring')}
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
					className="h-7 min-w-0 flex-1 border-0 bg-transparent px-3.5 text-sm shadow-none outline-none focus-visible:outline-none! ring-0 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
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
					className={cn(
						SPLIT_ITEM_CLASS,
						'h-7 min-w-0 flex-1 px-3.5 text-sidebar-foreground/70 hover:bg-sidebar-accent [&_svg]:size-3.5',
						marked && SPLIT_ITEM_ACTIVE_CLASS
					)}
					onClick={onPick}
					onDoubleClick={onRename}
					onKeyDown={(event) => {
						if (event.key === 'F2') onRename();
						if (event.key === 'Delete') onKill();
					}}
				>
					{branch && <span className="w-3 shrink-0 font-code text-xs opacity-60">{branch}</span>}
					<SquareTerminal className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
					<span>{name}</span>
					{place && <span className="min-w-0 shrink-[2] text-xs font-normal opacity-60">{place}</span>}
					{live && (
						<span className="ml-auto flex shrink-0">
							<Status live={live} />
						</span>
					)}
				</button>
			)}
		</li>
	);
}
