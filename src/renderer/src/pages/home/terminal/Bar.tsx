import type { ReactElement } from 'react';
import { Maximize2, Minimize2, SquareTerminal, X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { paneDrag } from './drag';
import type { Command } from './keys';
import { label } from './label';
import type { Live } from './live';
import { Status } from './Status';

// The bar over each of a bot's panes once there are several: what runs in it, a grip to drag the pane onto another by, and
// what shows it alone or closes it.
export function Bar({ session, live, alone, closable, act }: { readonly session: string; readonly live?: Live; readonly alone: boolean; readonly closable: boolean; readonly act: (command: Command) => void }): ReactElement {
	const { t } = useTranslation();
	const size = alone ? t('terminal.restore', 'Restore Panes') : t('terminal.maximizePane', 'Maximize Pane');
	return (
		<div
			draggable={!alone}
			className="flex h-7 shrink-0 cursor-grab items-center gap-1.5 border-b pr-1 pl-3 text-xs text-muted-foreground select-none group-focus-within/pane:text-foreground"
			onDragStart={(event) => {
				event.dataTransfer.setData(paneDrag, session);
				event.dataTransfer.effectAllowed = 'move';
			}}
			onClick={() => live?.focus()}
			onDoubleClick={() => act('maximize')}
		>
			<SquareTerminal className="size-3.5 shrink-0" strokeWidth={1.6} />
			<span className="min-w-0 flex-1 truncate">{live && label(live)}</span>
			{live && <Status live={live} />}
			<Button type="button" variant="ghost" size="icon-xs" aria-label={size} className="size-5 text-muted-foreground" onClick={() => act('maximize')}>
				{alone ? <Minimize2 /> : <Maximize2 />}
			</Button>
			{closable && (
				<Button type="button" variant="ghost" size="icon-xs" aria-label={t('terminal.closePane', 'Close Pane')} className="size-5 text-muted-foreground" onClick={() => act('close')}>
					<X />
				</Button>
			)}
		</div>
	);
}
