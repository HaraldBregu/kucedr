import type { CSSProperties, ReactElement } from 'react';
import { Pin } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { FollowingWindow } from '@shared/follows';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useFollows } from '@/hooks/follows';
import { cn } from '@/lib/utils';

// The pin in a window's bar that has the window follow the user to every desktop.
export function Follow({ window }: { readonly window: FollowingWindow }): ReactElement {
	const { t } = useTranslation();
	const [follows, change] = useFollows(window);
	const label = t('navigationBar.follow', 'Show on every desktop');
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon"
						aria-label={label}
						aria-pressed={follows}
						className={cn('size-8 shrink-0 rounded-full dark:hover:bg-accent', follows ? 'bg-accent text-accent-foreground' : 'text-muted-foreground')}
						style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
						onClick={() => change(!follows)}
					>
						<Pin />
					</Button>
				}
			/>
			<TooltipContent side="bottom">{label}</TooltipContent>
		</Tooltip>
	);
}
