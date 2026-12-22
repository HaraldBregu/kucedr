import { useEffect, useReducer, useRef, useState, type ReactElement } from 'react';
import { Columns2, GripVertical, RotateCw, Rows2, X } from 'lucide-react';
import '@xterm/xterm/css/xterm.css';
import type { TerminalProgram } from '@shared/terminal';
import { Button } from '@/components/ui/button';
import { paneDrag } from './drag';
import { Find } from './Find';
import { liveTerminal, type Live } from './live';

// One pane of a chat's terminal: the chat's coding agent's own program, answering as the chat's bot, or a shell when program
// is left out, in the given folder. A program that was typed in, or has work, keeps running while another chat is shown and
// when the window closes, and showing the chat again draws it from its replay; one already running, such as work handed to
// the bot, is shown as it is.
// Once the program exits, the pane is the user's shell until the program is started again. change splits the pane, or
// closes it when down is left out; a closable pane closes when its shell exits, and its Close ends its program, whose
// session stays with the bot's. A movable pane has a grip to drag it onto another by.
export function Pane({
	program,
	cwd,
	session,
	change,
	closable,
	movable,
	toolbar = true,
}: {
	readonly program?: TerminalProgram;
	readonly cwd?: string;
	readonly session: string;
	readonly change: (id: string, down?: boolean) => void;
	readonly closable: boolean;
	readonly movable: boolean;
	readonly toolbar?: boolean;
}): ReactElement {
	const host = useRef<HTMLDivElement>(null);
	const live = useRef<Live>(undefined);
	const [run, setRun] = useState(0);
	const [ended, setEnded] = useState<string>();
	const [shell, setShell] = useState(false);
	const [finding, setFinding] = useState<Live>();
	const [, refresh] = useReducer((count: number) => count + 1, 0);

	useEffect(() => {
		const element = host.current;
		if (!element) return;
		const current = liveTerminal(
			{ program, cwd, session, split: (down) => change(session, down), ...(closable ? { exited: () => change(session) } : {}) },
			element
		);
		live.current = current;
		const update = (): void => {
			setEnded(current.ended);
			setShell(Boolean(current.shell));
			setFinding(current.find.open ? current : undefined);
			refresh();
		};
		update();
		current.listeners.add(update);
		current.focus();
		return () => {
			current.listeners.delete(update);
			current.close();
		};
	}, [program, cwd, session, run, change, closable]);

	const restart = (): void => {
		live.current?.close(true);
		setRun((count) => count + 1);
	};

	return (
		<div data-pane={session} className="group/pane relative flex min-h-0 min-w-0 flex-1 flex-col">
			<div ref={host} className="min-h-0 flex-1 px-3 py-2 opacity-80" />
			{finding ? (
				<Find live={finding} />
			) : (
				toolbar && <div className="absolute top-2 right-4 z-10 flex items-center gap-1 rounded-md border bg-popover p-1 opacity-0 shadow-sm group-hover/pane:opacity-100 focus-within:opacity-100">
					{movable && (
						<span
							draggable
							title="Drag to Move"
							className="flex size-6 cursor-grab items-center justify-center text-muted-foreground [&_svg]:size-3"
							onDragStart={(event) => {
								event.dataTransfer.setData(paneDrag, session);
								event.dataTransfer.effectAllowed = 'move';
							}}
						>
							<GripVertical />
						</span>
					)}
					{shell && !ended && (
						<Button type="button" variant="ghost" size="icon-xs" title={`Start ${program} again`} aria-label={`Start ${program} again`} onClick={restart}>
							<RotateCw />
						</Button>
					)}
					<Button type="button" variant="ghost" size="icon-xs" title="Split Right" aria-label="Split Right" onClick={() => change(session, false)}>
						<Columns2 />
					</Button>
					<Button type="button" variant="ghost" size="icon-xs" title="Split Down" aria-label="Split Down" onClick={() => change(session, true)}>
						<Rows2 />
					</Button>
					{closable && (
						<Button type="button" variant="ghost" size="icon-xs" title="Close Pane" aria-label="Close Pane" onClick={() => (live.current?.close(true), change(session))}>
							<X />
						</Button>
					)}
				</div>
			)}
			{ended && (
				<div className="flex items-center gap-3 border-t px-4 py-2 text-sm text-muted-foreground">
					<span className="min-w-0 flex-1 truncate">{ended}</span>
					<Button type="button" variant="outline" size="sm" onClick={restart}>
						Restart
					</Button>
				</div>
			)}
		</div>
	);
}
