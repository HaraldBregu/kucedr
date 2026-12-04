import React from 'react';
import { ItemMedia } from '@/components/ui/item';
import { cn } from '@/lib/utils';

export function SettingsItemMedia({
	children,
	small,
}: {
	readonly children: React.ReactNode;
	readonly small?: boolean;
}): React.JSX.Element {
	return (
		<ItemMedia
			variant="icon"
			className={cn(
				'shrink-0 bg-muted/50',
				small ? 'size-7 rounded-lg [&>svg]:size-4' : 'size-10 rounded-2xl [&>svg]:size-5'
			)}
		>
			{children}
		</ItemMedia>
	);
}
