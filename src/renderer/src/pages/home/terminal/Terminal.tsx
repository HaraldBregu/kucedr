import { useCallback, useState, type ReactElement } from 'react';
import type { TerminalProgram } from '@shared/terminal';
import { cn } from '@/lib/utils';
import { frames } from './frames';
import { layout, type Layout } from './layout';
import { Pane } from './Pane';

// The terminal of a bot's chat, in panes: the first runs the chat's program, and each pane splits in two, side by side or
// one above the other, the new one a shell in the same folder. A shell's pane closes when its shell exits.
// ponytail: the panes added last only while the chat is shown; main-kept shells, when they should outlive a chat switch.
export function Terminal({ program, cwd, session }: { readonly program?: TerminalProgram; readonly cwd?: string; readonly session: string }): ReactElement {
	const [panes, setPanes] = useState<Layout>(session);
	// Splits a pane, or closes it when down is left out.
	const change = useCallback((id: string, down?: boolean): void => {
		const added = down === undefined ? undefined : { id: crypto.randomUUID(), down };
		setPanes((current) => layout(current, id, added) ?? current);
	}, []);

	return (
		<div className="relative min-h-0 flex-1">
			{frames(panes).map(({ id, left, top, width, height }) => (
				<div
					key={id}
					className={cn('absolute flex', left > 0 && 'border-l', top > 0 && 'border-t')}
					style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
				>
					<Pane program={id === session ? program : undefined} cwd={cwd} session={id} change={change} closable={id !== session} />
				</div>
			))}
		</div>
	);
}
