import type { ReactElement } from 'react';
import type { BotAvatar } from '@shared/bot';
import dragon from '@resources/bots/dragon.png';
import { cn } from '@/lib/utils';

// ponytail: every bot shows the same dragon; the stored colour recipe is not drawn. Pick the image per bot if they need telling apart.
export function BotAvatarView({ className = 'size-8' }: { readonly avatar: BotAvatar; readonly className?: string }): ReactElement {
	return <img src={dragon} alt="" aria-hidden="true" className={cn('inline-block shrink-0 rounded-md object-cover', className)} />;
}
