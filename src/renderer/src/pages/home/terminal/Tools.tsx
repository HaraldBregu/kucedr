import type { CSSProperties, ReactElement } from 'react';
import { Copy, MessageSquarePlus, MoreHorizontal, RotateCcw } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ask } from './ask';
import { beside } from './beside';
import type { Live } from './live';
import { menu } from './menu';
import { notes } from './notes';
import { output } from './output';
import type { Block } from './track';

// The actions of the command under the pointer, after what is noted of it, whose place they take.
export function Tools({ live, block, style }: { readonly live: Live; readonly block: Block; readonly style: CSSProperties }): ReactElement {
	const { t } = useTranslation();
	const actions: readonly { readonly label: string; readonly icon: ReactElement; readonly off?: boolean; readonly run: () => void }[] = [
		{ label: t('terminal.copyOutput', 'Copy Output'), icon: <Copy />, run: () => void navigator.clipboard.writeText(output(live.term, block)).catch(() => undefined) },
		{ label: t('terminal.again', 'Use Again'), icon: <RotateCcw />, off: Boolean(live.track.current?.output), run: () => live.insert(block.text) },
		// A bot's terminal has no chat beside it.
		...(live.program || !beside ? [] : [{ label: t('terminal.ask', 'Ask in Chat'), icon: <MessageSquarePlus />, run: () => ask(live, block) }]),
		{ label: t('terminal.more', 'More Actions'), icon: <MoreHorizontal />, run: () => menu(live, t, block) },
	];
	const note = notes(block, t);
	return (
		<div data-tools className="pointer-events-auto absolute right-4 flex items-center rounded-md border bg-popover p-0.5 shadow-sm" style={style}>
			{note && <span className="px-1.5 text-[11px] text-muted-foreground">{note}</span>}
			{actions.map(({ label, icon, off, run }) => (
				<Button key={label} type="button" variant="ghost" size="icon-xs" aria-label={label} disabled={off} className="size-5 text-muted-foreground" onClick={run}>
					{icon}
				</Button>
			))}
		</div>
	);
}
