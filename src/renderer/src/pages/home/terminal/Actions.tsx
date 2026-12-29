import type { CSSProperties, ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { Columns2, MoreHorizontal, Pause, Play, Search } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { AgentSessionSummary } from '@shared/agent_types';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SHORTCUTS } from '@shared/app_types';
import { platform } from '@/lib/platform';
import { pausable } from '../bots/pausable';
import type { Command } from './keys';
import type { Live } from './live';
import { menu } from './menu';

// The actions of a bot's terminal, in the page's header, for the pane last used; pane: as its menu takes it; chat: the bot's chat in it,
// which onPause pauses or lets go on.
export function Actions({
	live,
	slot,
	pane,
	chat,
	onPause,
}: {
	readonly live?: Live;
	readonly slot: HTMLElement;
	readonly pane: Parameters<typeof menu>[3];
	readonly chat?: AgentSessionSummary;
	readonly onPause: (paused: boolean) => void;
}): ReactElement {
	const { t } = useTranslation();
	const actions: readonly { readonly id?: string; readonly label: string; readonly icon: ReactElement; readonly command?: Command; readonly run: () => void }[] = [
		...(chat && pausable(chat)
			? [{ id: 'pause', label: chat.paused ? t('bots.resume', 'Resume') : t('bots.pause', 'Pause'), icon: chat.paused ? <Play /> : <Pause />, run: () => onPause(!chat.paused) }]
			: []),
		{ label: t('terminal.splitRight', 'Split Right'), icon: <Columns2 />, command: 'splitRight', run: () => live?.run('splitRight') },
		{ label: t('terminal.find', 'Find'), icon: <Search />, command: 'find', run: () => live?.run('find') },
		{ label: t('terminal.more', 'More Actions'), icon: <MoreHorizontal />, run: () => live && menu(live, t, undefined, pane) },
	];
	return createPortal(
		actions.map(({ id, label, icon, command, run }) => {
			const keys = SHORTCUTS.find((shortcut) => 'command' in shortcut && shortcut.command === command)?.[platform];
			return (
				<Tooltip key={id ?? label}>
					<TooltipTrigger
						render={
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label={label}
								disabled={!live}
								className="size-8 rounded-full [&_svg]:stroke-[1.8]"
								style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
								onMouseDown={(event) => event.preventDefault()}
								onClick={run}
							>
								{icon}
							</Button>
						}
					/>
					<TooltipContent side="bottom">{keys ? `${label} (${keys})` : label}</TooltipContent>
				</Tooltip>
			);
		}),
		slot
	);
}
