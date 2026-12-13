import type { MouseEvent, ReactElement, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

// A bot settings row: icon, title and hint, with the control on the right or, when below, under the title.
export function BotRow({
	icon: Icon,
	title,
	hint,
	below,
	children,
	onClick,
	onContextMenu,
	expanded,
}: {
	readonly icon?: LucideIcon;
	readonly title: ReactNode;
	readonly hint?: ReactNode;
	readonly below?: boolean;
	readonly children?: ReactNode;
	readonly onClick?: () => void;
	readonly onContextMenu?: (event: MouseEvent) => void;
	readonly expanded?: boolean;
}): ReactElement {
	const Root = onClick ? 'button' : 'div';
	const note = hint && <p className="text-xs text-muted-foreground">{hint}</p>;
	return (
		<Root
			type={onClick ? 'button' : undefined}
			onClick={onClick}
			onContextMenu={onContextMenu}
			aria-expanded={expanded}
			className={cn('group/row flex w-full gap-3 pl-3 text-left', onClick && 'outline-none hover:bg-muted focus-visible:bg-muted')}
		>
			{Icon && <Icon className="mt-3.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
			{below ? (
				<div className="flex min-w-0 flex-1 flex-col items-start gap-3 border-b border-border/60 py-3 pr-3 group-last/row:border-b-0">
					<div className="w-full">
						<div className="text-sm">{title}</div>
						{note}
					</div>
					{children}
				</div>
			) : (
				<div className={cn('min-w-0 flex-1 border-b border-border/60 py-1.5 pr-3 group-last/row:border-b-0', hint && 'pb-3')}>
					<div className="flex min-h-8 items-center gap-3">
						<div className="min-w-0 flex-1 text-sm">{title}</div>
						{children}
					</div>
					{note}
				</div>
			)}
		</Root>
	);
}
