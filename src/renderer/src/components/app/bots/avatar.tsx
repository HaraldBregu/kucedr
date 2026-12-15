import type { ReactElement } from 'react';
import type { BotAvatar } from '@shared/bot';
import { cn } from '@/lib/utils';
import { libraryFileUrl } from '@/pages/settings/pages/library/url';
import { IMAGES } from './images';

// The bot's picture; bots made before pictures could be picked show the plain dragon. The stored colour recipe is not drawn.
export function BotAvatarView({ avatar, className = 'size-8' }: { readonly avatar: BotAvatar; readonly className?: string }): ReactElement {
	return (
		<img
			src={avatar.file ? libraryFileUrl(avatar.file) : (IMAGES[avatar.image ?? ''] ?? IMAGES.dragon)}
			alt=""
			aria-hidden="true"
			onError={(event) => {
				const fallback = IMAGES[avatar.image ?? ''] ?? IMAGES.dragon;
				if (event.currentTarget.getAttribute('src') !== fallback) event.currentTarget.src = fallback;
			}}
			className={cn('inline-block shrink-0 rounded-md object-cover', className)}
		/>
	);
}
