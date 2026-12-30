import type { ReactElement } from 'react';
import type { BotAvatar } from '@shared/bot';
import { cn } from '@/lib/utils';
import { libraryFileUrl } from '@/pages/library/url';
import { IMAGES } from './images';
import { MOTION } from './motion';

// The bot's picture, which moves while the pointer is over it; bots made before pictures could be picked show the plain dragon.
// A picture from the library has no motion. The stored colour recipe is not drawn.
export function BotAvatarView({ avatar, className = 'size-8' }: { readonly avatar: BotAvatar; readonly className?: string }): ReactElement {
	const name = avatar.image?.replace(/^portraits-/, '');
	const image = name && IMAGES[name] ? name : 'dragon';
	return (
		<span aria-hidden="true" className={cn('group/avatar relative inline-block shrink-0 overflow-hidden rounded-md', className)}>
			<img
				src={avatar.file ? libraryFileUrl(avatar.file) : IMAGES[image]}
				alt=""
				onError={(event) => {
					const fallback = IMAGES[image];
					if (event.currentTarget.getAttribute('src') !== fallback) event.currentTarget.src = fallback;
				}}
				className="block size-full object-cover"
			/>
			{!avatar.file && MOTION[image] && (
				<span
					style={{ backgroundImage: `url("${MOTION[image]}")` }}
					className="absolute inset-0 hidden bg-cover motion-safe:group-hover/avatar:block"
				/>
			)}
		</span>
	);
}
