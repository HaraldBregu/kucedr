import type { ReactNode } from 'react';

export function ActivitySection({
	title,
	action,
	children,
}: {
	readonly title: string;
	readonly action?: ReactNode;
	readonly children: ReactNode;
}): React.JSX.Element {
	return (
		<section className="flex flex-col">
			<div className="flex h-7 items-center justify-between gap-2 px-2">
				<h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
				{action}
			</div>
			{children}
		</section>
	);
}
