import { useCallback, useState, type ReactElement } from 'react';
import type { TerminalProgram } from '@shared/terminal';
import { cn } from '@/lib/utils';
import { paneDrag } from './drag';
import { frames } from './frames';
import { layout, type Layout } from './layout';
import { Pane } from './Pane';
import { swap } from './swap';

// The terminal of a bot's chat, in panes: the first runs the chat's program, and each pane splits in two, side by side or
// one above the other, the new one a new terminal session of the bot on the same program, listed with the bot's sessions.
// A pane dragged by its grip onto another takes its place, and the other the dragged one's.
// ponytail: the panes are laid out only while the chat is shown; their sessions run on and open from the bot's sessions.
export function Terminal({
	program,
	cwd,
	session,
	bot,
}: {
	readonly program?: TerminalProgram;
	readonly cwd?: string;
	readonly session: string;
	// The bot's id, which a split starts a session of.
	readonly bot?: string;
}): ReactElement {
	const [panes, setPanes] = useState<Layout>(session);
	const [over, setOver] = useState<string>();
	// Splits a pane, or closes it when down is left out.
	const change = useCallback(
		(id: string, down?: boolean): void => {
			if (down === undefined) return setPanes((current) => layout(current, id) ?? current);
			if (!bot || !program) return;
			const added = crypto.randomUUID();
			void window.bots
				.start(bot, added, program)
				.then(() => setPanes((current) => layout(current, id, { id: added, down }) ?? current))
				.catch(() => undefined);
		},
		[bot, program]
	);
	const placed = frames(panes);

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
					<Pane program={program} cwd={cwd} session={id} change={change} closable={id !== session} movable={placed.length > 1} />
					{over === id && <div className="pointer-events-none absolute inset-0 z-20 bg-primary/10" />}
				</div>
			))}
		</div>
	);
}
