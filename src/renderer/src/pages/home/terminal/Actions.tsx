import type { CSSProperties, ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { Columns2, MoreHorizontal, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SHORTCUTS } from '@shared/app_types';
import { platform } from '@/lib/platform';
import type { Command } from './keys';
import type { Live } from './live';
import { menu } from './menu';

// The actions of a bot's terminal, in the page's header, for the pane last used; pane: as its menu takes it.
export function Actions({ live, slot, pane }: { readonly live?: Live; readonly slot: HTMLElement; readonly pane: Parameters<typeof menu>[3] }): ReactElement {
	const { t } = useTranslation();
	const actions: readonly { readonly label: string; readonly icon: ReactElement; readonly command?: Command; readonly run: () => void }[] = [
		{ label: t('terminal.splitRight', 'Split Right'), icon: <Columns2 />, command: 'splitRight', run: () => live?.run('splitRight') },
		{ label: t('terminal.find', 'Find'), icon: <Search />, command: 'find', run: () => live?.run('find') },
		{ label: t('terminal.more', 'More Actions'), icon: <MoreHorizontal />, run: () => live && menu(live, t, undefined, pane) },
	];
	return createPortal(
		actions.map(({ label, icon, command, run }) => {
			const keys = SHORTCUTS.find((shortcut) => 'command' in shortcut && shortcut.command === command)?.[platform];
			return (
				<Tooltip key={label}>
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
