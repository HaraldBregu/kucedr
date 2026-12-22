import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import type { TerminalProgram } from '@shared/terminal';
import { cn } from '@/lib/utils';
import { Actions } from './Actions';
import { dividers } from './dividers';
import { paneDrag } from './drag';
import { frames } from './frames';
import type { Command } from './keys';
import { layout, type Layout } from './layout';
import { shown } from './live';
import { near } from './near';
import { Pane } from './Pane';
import { Recent } from './Recent';
import { resize } from './resize';
import { swap } from './swap';
import { usePanes } from './usePanes';
import { useShown } from './useShown';

// The terminal of a bot's chat, in panes: the first runs the chat's program, and each pane splits in two, side by side or
// one above the other, the new one a new terminal session of the bot on the same program, listed with the bot's sessions; its
// actions are in the page's header, and each of several panes has a bar over it.
// A pane dragged by its bar onto another takes its place, and the other the dragged one's; the line between two panes drags to
// give one more of their space, and evens them on a double click. One pane can be shown alone, the others running on.
export function Terminal({
	program,
	cwd,
	session,
	bot,
	saved,
	first,
	onPanes,
	onAct,
}: {
	readonly program?: TerminalProgram;
	readonly cwd?: string;
	readonly session: string;
	// The bot's id, which a split starts a session of.
	readonly bot?: string;
	// The panes as they were laid out before, to start from.
	readonly saved?: Layout;
	// The folder and the shell a pane's shell starts with anew.
	readonly first?: (id: string) => { readonly folder?: string; readonly shell?: string } | undefined;
	// Told the panes' ids, in order, whenever they change, how to split or close one, and their layout.
	readonly onPanes?: (ids: string[], change: (id: string, down?: boolean) => void, panes: Layout) => void;
	// Runs the commands that are not the panes' own, and closes one; false when the command does not apply.
	readonly onAct?: (id: string, command: Command) => boolean;
}): ReactElement {
	const [panes, setPanes, ready] = usePanes(session, bot, saved);
	const [over, setOver] = useState<string>();
	const [alone, setAlone] = useState<string>();
	const [recent, setRecent] = useState<string>();
	// The pane last used, which the header's actions are for.
	const [used, setUsed] = useState(session);
	// A split's shell starts in the folder and on the shell of the pane it was split from.
	const starts = useRef<Record<string, { readonly folder?: string; readonly shell?: string }>>({});
	// Splits a pane, or closes it when down is left out.
	const change = useCallback(
		(id: string, down?: boolean): void => {
			setAlone(undefined);
			if (down === undefined) return setPanes((current) => layout(current, id) ?? current);
			const added = crypto.randomUUID();
			const live = shown.get(id);
			starts.current[added] = { folder: live?.folder(), shell: live?.shell };
			const split = (): void => setPanes((current) => layout(current, id, { id: added, down }) ?? current);
			if (!bot || !program) return split();
			void window.bots
				.start(bot, added, program)
				.then(split)
				.catch(() => undefined);
		},
		[bot, program, setPanes]
	);
	const placed = frames(panes);
	useEffect(() => {
		// Each pane laid out again took the focus.
		if (bot && ready) shown.get(session)?.focus();
	}, [bot, ready, session]);
	useEffect(() => onPanes?.(frames(panes).map(({ id }) => id), change, panes), [panes, onPanes, change]);
	const act = (id: string, command: Command): boolean => {
		const several = placed.length > 1;
		switch (command) {
			case 'splitRight':
			case 'splitDown':
				change(id, command === 'splitDown');
				return true;
			case 'maximize':
				if (several) setAlone(alone ? undefined : id);
				return several || Boolean(onAct?.(id, command));
			case 'left':
			case 'right':
			case 'up':
			case 'down': {
				const next = alone ? undefined : near(placed, id, command);
				if (next) shown.get(next)?.focus();
				return several;
			}
			case 'recent':
				if (![...shown.values()].some(({ track }) => track.blocks.length)) return false;
				setRecent(id);
				return true;
			case 'close': {
				if (onAct) return onAct(id, command);
				if (id === session) return false;
				shown.get(id)?.close(true);
				change(id);
				const rest = placed.find((pane) => pane.id !== id);
				if (rest) setTimeout(() => shown.get(rest.id)?.focus());
				return true;
			}
			default:
				return Boolean(onAct?.(id, command));
		}
	};
	const live = useShown(placed.some(({ id }) => id === used) ? used : session);
	// ponytail: the page's header is there once the first terminal shows, which renders this again.
	const slot = bot ? document.getElementById('terminal-slot') : null;

	return (
		<div className="relative min-h-0 flex-1">
			{slot && <Actions live={live} slot={slot} />}
			{recent && <Recent session={recent} onClose={() => setRecent(undefined)} />}
			{placed.map(({ id, left, top, width, height }) => (
				<div
					key={id}
					className={cn('absolute flex', !alone && left > 0 && 'border-l', !alone && top > 0 && 'border-t', alone && alone !== id && 'hidden')}
					style={alone ? { inset: 0 } : { left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
					onFocus={() => setUsed(id)}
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
					<Pane
						program={program}
						cwd={cwd}
						session={id}
						first={(pane) => starts.current[pane] ?? first?.(pane)}
						act={act}
						closable={id !== session || Boolean(onAct)}
						bar={Boolean(bot) && placed.length > 1}
						alone={alone === id}
					/>
					{over === id && <div className="pointer-events-none absolute inset-0 z-20 bg-primary/10" />}
				</div>
			))}
			{!alone &&
				dividers(panes).map(({ path, down, size, left, top, width, height }) => (
					<div
						key={path}
						role="separator"
						aria-orientation={down ? 'horizontal' : 'vertical'}
						className={cn('absolute z-10 hover:bg-primary/30 active:bg-primary/30', down ? 'h-1.5 -translate-y-1/2 cursor-row-resize' : 'w-1.5 -translate-x-1/2 cursor-col-resize')}
						style={down ? { left: `${left}%`, top: `${top + height * size}%`, width: `${width}%` } : { left: `${left + width * size}%`, top: `${top}%`, height: `${height}%` }}
						onDoubleClick={() => setPanes((current) => resize(current, path, 0.5))}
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
