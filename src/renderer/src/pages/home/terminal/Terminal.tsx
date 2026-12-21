import { useCallback, useEffect, useState, type ReactElement } from 'react';
import type { TerminalProgram } from '@shared/terminal';
import { cn } from '@/lib/utils';
import { dividers } from './dividers';
import { paneDrag } from './drag';
import { frames } from './frames';
import { layout, type Layout } from './layout';
import { Pane } from './Pane';
import { resize } from './resize';
import { swap } from './swap';

// The terminal of a bot's chat, in panes: the first runs the chat's program, and each pane splits in two, side by side or
// one above the other, the new one a new terminal session of the bot on the same program, listed with the bot's sessions.
// A pane dragged by its grip onto another takes its place, and the other the dragged one's; the line between two panes
// drags to give one more of their space.
// ponytail: the panes are laid out only while the chat is shown; their sessions run on and open from the bot's sessions.
export function Terminal({
	program,
	cwd,
	session,
	bot,
	saved,
	onPanes,
}: {
	readonly program?: TerminalProgram;
	readonly cwd?: string;
	readonly session: string;
	// The bot's id, which a split starts a session of.
	readonly bot?: string;
	// The panes as they were laid out before, to start from.
	readonly saved?: Layout;
	// Told the panes' ids, in order, whenever they change, how to split or close one, and their layout; the panes then show no
	// toolbar.
	readonly onPanes?: (ids: string[], change: (id: string, down?: boolean) => void, panes: Layout) => void;
}): ReactElement {
	const [panes, setPanes] = useState<Layout>(saved ?? session);
	const [over, setOver] = useState<string>();
	// Splits a pane, or closes it when down is left out.
	const change = useCallback(
		(id: string, down?: boolean): void => {
			if (down === undefined) return setPanes((current) => layout(current, id) ?? current);
			const added = crypto.randomUUID();
			if (!bot || !program) return setPanes((current) => layout(current, id, { id: added, down }) ?? current);
			void window.bots
				.start(bot, added, program)
				.then(() => setPanes((current) => layout(current, id, { id: added, down }) ?? current))
				.catch(() => undefined);
		},
		[bot, program]
	);
	const placed = frames(panes);
	useEffect(() => onPanes?.(frames(panes).map(({ id }) => id), change, panes), [panes, onPanes, change]);

	return (
		<div className="relative min-h-0 flex-1">
			{placed.map(({ id, left, top, width, height }) => (
				<div
					key={id}
					className={cn('absolute flex', left > 0 && 'border-l', top > 0 && 'border-t')}
					style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
					onDragOver={(event) => {
						if (!event.dataTransfer.types.includes(paneDrag)) return;
						event.preventDefault();
						setOver(id);
					}}
					onDragLeave={(event) => {
						if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(undefined);
					}}
					onDrop={(event) => {
						const dragged = event.dataTransfer.getData(paneDrag);
						setOver(undefined);
						if (!dragged) return;
						event.preventDefault();
						setPanes((current) => swap(current, dragged, id));
					}}
				>
					<Pane program={program} cwd={cwd} session={id} change={change} closable={id !== session} movable={placed.length > 1} toolbar={!onPanes} />
					{over === id && <div className="pointer-events-none absolute inset-0 z-20 bg-primary/10" />}
				</div>
			))}
			{dividers(panes).map(({ path, down, size, left, top, width, height }) => (
				<div
					key={path}
					role="separator"
					aria-orientation={down ? 'horizontal' : 'vertical'}
					className={cn('absolute z-10 hover:bg-primary/30 active:bg-primary/30', down ? 'h-1.5 -translate-y-1/2 cursor-row-resize' : 'w-1.5 -translate-x-1/2 cursor-col-resize')}
					style={down ? { left: `${left}%`, top: `${top + height * size}%`, width: `${width}%` } : { left: `${left + width * size}%`, top: `${top}%`, height: `${height}%` }}
					onPointerDown={(event) => {
						event.preventDefault();
						event.currentTarget.setPointerCapture(event.pointerId);
					}}
					onPointerMove={(event) => {
						const area = event.currentTarget.parentElement?.getBoundingClientRect();
						if (!area || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
						const at = down ? ((event.clientY - area.top) / area.height) * 100 - top : ((event.clientX - area.left) / area.width) * 100 - left;
						const next = Math.min(0.9, Math.max(0.1, at / (down ? height : width)));
						setPanes((current) => resize(current, path, next));
					}}
				/>
			))}
		</div>
	);
}
