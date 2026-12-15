import { useEffect, useRef, useState, type ReactElement } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal as XTerm } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import type { TerminalProgram } from '@shared/terminal';
import { Button } from '@/components/ui/button';

// One terminal running a coding agent's own program, or the shell when program is left out, in the given folder;
// with a bot's chat session the program answers as that bot.
export function Terminal({ program, cwd, session }: { readonly program?: TerminalProgram; readonly cwd?: string; readonly session?: string }): ReactElement {
	const host = useRef<HTMLDivElement>(null);
	const [run, setRun] = useState(0);
	const [ended, setEnded] = useState<string>();

	useEffect(() => {
		const element = host.current;
		if (!element) return;
		const style = getComputedStyle(element);
		const term = new XTerm({
			fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
			fontSize: 13,
			cursorBlink: true,
			allowTransparency: true,
			theme: { background: '#00000000', foreground: style.color, cursor: style.color },
		});
		const fit = new FitAddon();
		term.loadAddon(fit);
		term.open(element);
		const id = crypto.randomUUID();
		let alive = true;
		let started = false;
		const offData = window.terminalAPI.onData((event) => {
			if (event.id === id) term.write(event.data);
		});
		const offExit = window.terminalAPI.onExit((event) => {
			if (event.id === id) setEnded(`Exited with code ${event.exitCode}.`);
		});
		const input = term.onData((data) => window.terminalAPI.write({ id, data }));
		const resize = term.onResize(({ cols, rows }) => window.terminalAPI.resize({ id, cols, rows }));
		// A hidden tab has no size, so it is fitted when it shows again; the program starts at the first real size, so it draws for it.
		let settle: ReturnType<typeof setTimeout> | undefined;
		const observer = new ResizeObserver(() => {
			if (element.clientWidth === 0 || element.clientHeight === 0) return;
			if (started) {
				// One resize once the size settles, so a sliding panel does not redraw the program at every width it passes.
				clearTimeout(settle);
				settle = setTimeout(() => fit.fit(), 100);
				return;
			}
			fit.fit();
			started = true;
			window.terminalAPI
				.create({ id, cwd, cols: term.cols, rows: term.rows, ...(program ? { program } : {}), ...(session ? { session } : {}) })
				.then(() => {
					if (alive) term.focus();
					else void window.terminalAPI.kill({ id });
				})
				.catch((reason: unknown) => setEnded(reason instanceof Error ? reason.message : String(reason)));
		});
		observer.observe(element);
		return () => {
			alive = false;
			clearTimeout(settle);
			observer.disconnect();
			input.dispose();
			resize.dispose();
			offData();
			offExit();
			void window.terminalAPI.kill({ id }).catch(() => undefined);
			term.dispose();
		};
	}, [program, cwd, session, run]);

	return (
		<div className="relative flex min-h-0 flex-1 flex-col">
			<div ref={host} className="min-h-0 flex-1 px-3 py-2" />
			{ended && (
				<div className="flex items-center gap-3 border-t px-4 py-2 text-sm text-muted-foreground">
					<span className="min-w-0 flex-1 truncate">{ended}</span>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => {
							setEnded(undefined);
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
