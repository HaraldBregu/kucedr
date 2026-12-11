import type { ReactElement } from 'react';
import type { BotAvatar } from '@shared/bot';
import { cn } from '@/lib/utils';

const SHADOWS: Record<BotAvatar['shadow'], string> = {
	none: 'none',
	soft: 'drop-shadow(0 2px 3px rgb(0 0 0 / 0.3))',
	hard: 'drop-shadow(1.5px 1.5px 0 rgb(0 0 0 / 0.45))',
	glow: 'drop-shadow(0 0 4px rgb(255 255 255 / 0.8))',
};

// The white Kucedr mark centred on a tile of the bot's gradient; the shadow sits on a wrapper so the mask keeps it.
export function BotAvatarView({ avatar, className = 'size-8' }: { readonly avatar: BotAvatar; readonly className?: string }): ReactElement {
	return (
		<span
			aria-hidden="true"
			className={cn('inline-flex shrink-0 items-center justify-center rounded-md', className)}
			style={{ background: `linear-gradient(${avatar.angle}deg, ${avatar.from}, ${avatar.to})` }}
		>
			<span className="size-3/4" style={{ filter: SHADOWS[avatar.shadow] }}>
				<span className="app-logo block size-full bg-white" />
			</span>
		</span>
	);
}
