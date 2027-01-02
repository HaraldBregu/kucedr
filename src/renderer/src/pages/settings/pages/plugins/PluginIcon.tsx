import React from 'react';
import { Plug } from '@kucedr/icons';
import type { PluginInfo } from '@shared/plugin_types';
import { cn } from '@/lib/utils';
import { useIcon } from './icon';

export default function PluginIcon({
	plugin,
	className,
}: {
	readonly plugin: Pick<PluginInfo, 'icon' | 'iconDark'>;
	readonly className: string;
}): React.JSX.Element {
	const icon = useIcon(plugin.icon);
	const iconDark = useIcon(plugin.iconDark);
	if (!icon) {
		return (
			<div
				className={cn(
					'flex shrink-0 items-center justify-center rounded-xl bg-muted/50 text-muted-foreground',
					className
				)}
			>
				<Plug className="size-1/2" aria-hidden="true" />
			</div>
		);
	}
	return (
		<>
			<img
				src={icon}
				alt=""
				className={cn('shrink-0 rounded-md object-contain', iconDark && 'dark:hidden', className)}
			/>
			{iconDark && (
				<img
					src={iconDark}
					alt=""
					className={cn('hidden shrink-0 rounded-md object-contain dark:block', className)}
				/>
			)}
		</>
	);
}
