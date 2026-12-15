import { useEffect, useReducer, useRef, useState, type ReactElement } from 'react';
import '@xterm/xterm/css/xterm.css';
import type { TerminalProgram } from '@shared/terminal';
import { Button } from '@/components/ui/button';
import { Find } from './Find';
import { liveTerminal, type Live } from './live';

// The terminal of a bot's chat: its coding agent's own program, or the shell when program is left out, in the given folder,
// answering as the chat's bot. A program keeps running while another chat is shown and when the window closes, and showing
// the chat again draws it from its replay; one already running, such as work handed to the bot, is shown as it is.
export function Terminal({ program, cwd, session }: { readonly program?: TerminalProgram; readonly cwd?: string; readonly session: string }): ReactElement {
	const host = useRef<HTMLDivElement>(null);
	const live = useRef<Live>(undefined);
	const [run, setRun] = useState(0);
	const [ended, setEnded] = useState<string>();
	const [finding, setFinding] = useState<Live>();
	const [, refresh] = useReducer((count: number) => count + 1, 0);

	useEffect(() => {
		const element = host.current;
		if (!element) return;
		const current = liveTerminal({ program, cwd, session }, element);
		live.current = current;
		const update = (): void => {
			setEnded(current.ended);
			setFinding(current.find.open ? current : undefined);
			refresh();
		};
		update();
		current.listeners.add(update);
		current.focus();
		return () => {
			current.listeners.delete(update);
			current.element.remove();
		};
	}, [program, cwd, session, run]);

	return (
		<div className="relative flex min-h-0 flex-1 flex-col">
			<div ref={host} className="min-h-0 flex-1 px-3 py-2" />
			{finding && <Find live={finding} />}
			{ended && (
				<div className="flex items-center gap-3 border-t px-4 py-2 text-sm text-muted-foreground">
					<span className="min-w-0 flex-1 truncate">{ended}</span>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => {
							live.current?.close();
							setRun((count) => count + 1);
						}}
					>
						Restart
					</Button>
				</div>
			)}
		</div>
	);
}
