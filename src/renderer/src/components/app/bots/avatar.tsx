import type { ReactElement } from 'react';
import type { BotAvatar } from '@shared/bot';
import { cn } from '@/lib/utils';

const SHADOWS: Record<BotAvatar['shadow'], (color: string) => string> = {
	none: () => 'none',
	soft: () => 'drop-shadow(0 2px 3px rgb(0 0 0 / 0.3))',
	hard: () => 'drop-shadow(1.5px 1.5px 0 rgb(0 0 0 / 0.45))',
	glow: (color) => `drop-shadow(0 0 4px ${color})`,
};

// The Kucedr mark painted with the bot's gradient, centred on a white tile; the shadow sits on a wrapper so the mask keeps it.
export function BotAvatarView({ avatar, className = 'size-8' }: { readonly avatar: BotAvatar; readonly className?: string }): ReactElement {
	return (
		<span
			aria-hidden="true"
			className={cn('inline-flex shrink-0 items-center justify-center rounded-md bg-white', className)}
		>
			<span className="size-3/4" style={{ filter: SHADOWS[avatar.shadow](avatar.from) }}>
				<span
					className="app-logo block size-full"
					style={{ background: `linear-gradient(${avatar.angle}deg, ${avatar.from}, ${avatar.to})` }}
				/>
			</span>
		</span>
	);
}
