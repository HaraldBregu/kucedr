import { useEffect, useEffectEvent, useRef, useState, type ReactElement } from 'react';
import '@xterm/xterm/css/xterm.css';
import { useTranslation } from 'react-i18next';
import type { ChatProgram } from '@shared/terminal';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { at } from './at';
import { Bar } from './Bar';
import { Blocks } from './Blocks';
import { Dictate } from './Dictate';
import { Find } from './Find';
import type { Command } from './keys';
import { liveTerminal } from './live';
import { menu } from './menu';
import { useDictate } from './useDictate';
import { useShown } from './useShown';

// One pane of a chat's terminal: the chat's coding agent's own program, answering as the chat's bot, or a shell when program is
// shell or left out, in the given folder; first tells the folder and the shell one starts with anew. A program that was typed in, or
// has work, keeps running while another chat is shown and when the window closes, and showing the chat again draws it from its
// replay; one already running, such as work handed to the bot, is shown as it is.
// Once the program exits, the pane is the user's shell until the program is started again. act runs the commands that are the
// panes', false when one does not apply; a closable pane closes when its shell exits. several: it is not the only pane. bar: the
// pane has a bar over it, with its title, the name the user gave it, which onRename changes; alone: it is shown alone. paused: the user paused what its program works on, which goes on with onResume.
export function Pane({
	program,
	cwd,
	session,
	first,
	act,
	closable,
	several,
	bar,
	title,
	onRename,
	alone,
	paused,
	onResume,
}: {
	readonly program?: ChatProgram;
	readonly cwd?: string;
	readonly session: string;
	readonly first?: (id: string) => { readonly folder?: string; readonly shell?: string } | undefined;
	readonly act: (id: string, command: Command) => boolean;
	readonly closable: boolean;
	readonly several: boolean;
	readonly bar: boolean;
	readonly title?: string;
	readonly onRename?: (name: string) => void;
	readonly alone: boolean;
	readonly paused?: boolean;
	readonly onResume: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const host = useRef<HTMLDivElement>(null);
	const live = useShown(session);
	const [run, setRun] = useState(0);
	const { confirm, dialog } = useConfirmation();
	const speech = useDictate(live);
	const perform = useEffectEvent((command: Command) => (command === 'dictate' ? (speech.toggle(), true) : act(session, command)));
	const start = useEffectEvent((element: HTMLElement) =>
		liveTerminal(
			{
				program,
				cwd,
				session,
				...first?.(session),
				act: (command) => perform(command),
				...(closable ? { exited: () => void perform('close') } : {}),
				sure: (count) =>
					confirm({
						title: t('terminal.pasteTitle', { count, defaultValue: 'Paste {{count}} lines?' }),
						description: t('terminal.pasteDescription', 'This shell runs each line as soon as it is pasted.'),
						confirmLabel: t('terminal.paste', 'Paste'),
						confirmVariant: 'default',
					}),
			},
			element
		)
	);

	useEffect(() => {
		if (!host.current) return;
		const current = start(host.current);
		current.focus();
		return () => {
			window.terminalAPI.focus(Boolean(document.activeElement?.closest('[data-pane]')));
			current.close();
		};
	}, [program, cwd, session, run]);

	const restart = (): void => {
		live?.close(true);
		setRun((count) => count + 1);
	};
	const again = t('terminal.startAgain', { name: program, defaultValue: 'Start {{name}} again' });
	const exited = live?.ended ?? (program && program !== 'shell' && live?.shell ? t('terminal.left', { name: program, defaultValue: '{{name}} exited, this is your shell' }) : undefined);
	const resume = (): void => {
		// Its program is opened again for what it is to go on with, which this pane then shows.
		if (exited) restart();
		onResume();
	};

	return (
		<div
			data-pane={session}
			className="group/pane relative flex min-h-0 min-w-0 flex-1 flex-col"
			onFocus={() => window.terminalAPI.focus(true)}
			onBlur={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget)) window.terminalAPI.focus(false);
			}}
		>
			{dialog}
			{bar && <Bar session={session} live={live} title={title} onRename={onRename} several={several} alone={alone} closable={closable} act={(command) => act(session, command)} />}
			<div
				className="relative min-h-0 flex-1"
				onContextMenu={(event) => {
					if (!live || !live.element.contains(event.target as Node)) return;
					event.preventDefault();
					menu(live, t, at(live, event.clientY), { several, closable });
				}}
				onDragOver={(event) => {
					if (!event.dataTransfer.types.includes('Files')) return;
					event.preventDefault();
					event.stopPropagation();
					event.dataTransfer.dropEffect = 'copy';
				}}
				onDrop={(event) => {
					if (!event.dataTransfer.files.length) return;
					event.preventDefault();
					event.stopPropagation();
					live?.drop([...event.dataTransfer.files]);
				}}
			>
				<div ref={host} className="h-full" />
				{live && (!program || live.shell) && <Blocks live={live} />}
				{live?.find.open && <Find live={live} />}
				<Dictate speech={speech} hover={several} />
			</div>
			{(paused || exited) && (
				<div className="flex items-center gap-3 border-t px-4 py-1.5 text-xs text-muted-foreground">
					<span className="min-w-0 flex-1 truncate">{paused ? t('bots.pausedTerminal', 'Paused. It goes on where it left off when you resume it.') : exited}</span>
					<Button type="button" variant="outline" size="xs" onClick={paused ? resume : restart}>
						{paused ? t('bots.resume', 'Resume') : live?.ended ? t('terminal.restart', 'Restart') : again}
					</Button>
				</div>
			)}
		</div>
	);
}
