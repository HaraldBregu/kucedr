import React from 'react';
import { ItemMedia } from '@/components/ui/item';

export function SettingsItemMedia({
	children,
}: {
	readonly children: React.ReactNode;
}): React.JSX.Element {
	return (
		<ItemMedia
			variant="icon"
			className="size-8 shrink-0 rounded-lg bg-muted/50 [&>svg]:size-4.5"
		>
			{children}
		</ItemMedia>
	);
}
