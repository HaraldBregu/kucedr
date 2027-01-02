import { useState, type ReactElement } from 'react';
import { Columns2, Maximize2, Minimize2, MoreHorizontal, Pencil, Rows2, SquareTerminal, Trash2 } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { paneDrag } from './drag';
import type { Command } from './keys';
import { label } from './label';
import type { Live } from './live';
import { menu } from './menu';
import { Rename } from './Rename';
import { Status } from './Status';

// The bar over a pane: at its left the name the user gave it, else what runs in it, which a double click or the pencil changes where onRename
// is given, and at its right what splits, maximizes and kills it. One of several panes drags onto another by it.
export function Bar({
	session,
	live,
	title,
	several,
	alone,
	closable,
	act,
	onRename,
}: {
	readonly session: string;
	readonly live?: Live;
	readonly title?: string;
	readonly several: boolean;
	readonly alone: boolean;
	readonly closable: boolean;
	readonly act: (command: Command) => void;
	// The name given, empty for none.
	readonly onRename?: (name: string) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [renaming, setRenaming] = useState(false);
	const name = title ?? (live && label(live)) ?? t('terminal.title', 'Terminal');
	const movable = several && !alone && !renaming;
	const actions: readonly { readonly label: string; readonly icon: ReactElement; readonly run: () => void }[] = [
		...(onRename ? [{ label: t('common.rename', 'Rename'), icon: <Pencil />, run: () => setRenaming(true) }] : []),
		{ label: t('terminal.splitRight', 'Split Right'), icon: <Columns2 />, run: () => act('splitRight') },
		{ label: t('terminal.splitDown', 'Split Down'), icon: <Rows2 />, run: () => act('splitDown') },
		...(several
			? [{ label: alone ? t('terminal.restore', 'Restore Panes') : t('terminal.maximizePane', 'Maximize Pane'), icon: alone ? <Minimize2 /> : <Maximize2 />, run: () => act('maximize') }]
			: []),
		{ label: t('terminal.more', 'More Actions'), icon: <MoreHorizontal />, run: () => live && menu(live, t, undefined, { several, closable }) },
		...(closable ? [{ label: t('terminal.kill', 'Kill Terminal'), icon: <Trash2 />, run: () => act('close') }] : []),
	];
	return (
		<div
			draggable={movable}
			className={`flex h-8 shrink-0 items-center gap-1.5 border-b pr-1.5 pl-3 text-xs text-muted-foreground select-none group-focus-within/pane:text-foreground ${movable ? 'cursor-grab' : ''}`}
			onDragStart={(event) => {
				event.dataTransfer.setData(paneDrag, session);
				event.dataTransfer.effectAllowed = 'move';
			}}
			onClick={() => !renaming && live?.focus()}
			onDoubleClick={() => !renaming && act('maximize')}
		>
			<SquareTerminal className="size-3.5 shrink-0" />
			{renaming ? (
				<Rename
					name={name}
					title={title}
					className="h-6 px-0 text-xs md:text-xs"
					onRenamed={(next) => {
						setRenaming(false);
						onRename?.(next);
					}}
					onDone={() => live?.focus()}
				/>
			) : (
				<div className="flex min-w-0 flex-1">
					<span
						className="truncate"
						title={onRename && t('common.rename', 'Rename')}
						onDoubleClick={(event) => {
							if (!onRename) return;
							event.stopPropagation();
							setRenaming(true);
						}}
					>
						{name}
					</span>
				</div>
			)}
			{live && <Status live={live} />}
			<div className="flex shrink-0 items-center gap-0.5" onDoubleClick={(event) => event.stopPropagation()}>
				{actions.map(({ label, icon, run }) => (
					<Button key={label} type="button" variant="ghost" size="icon-xs" aria-label={label} title={label} className="text-muted-foreground" onClick={run}>
						{icon}
					</Button>
				))}
			</div>
		</div>
	);
}
