import type { ReactElement, ReactNode } from 'react';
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
	expanded,
}: {
	readonly icon: LucideIcon;
	readonly title: ReactNode;
	readonly hint?: ReactNode;
	readonly below?: boolean;
	readonly children?: ReactNode;
	readonly onClick?: () => void;
	readonly expanded?: boolean;
}): ReactElement {
	const Root = onClick ? 'button' : 'div';
	return (
		<Root
			type={onClick ? 'button' : undefined}
			onClick={onClick}
			aria-expanded={expanded}
			className={cn('group/row flex w-full gap-3 pl-3 text-left', onClick && 'outline-none hover:bg-muted focus-visible:bg-muted')}
		>
			<Icon className={cn('size-4 shrink-0 text-muted-foreground', below ? 'mt-3.5' : 'self-center')} aria-hidden="true" />
			<div
				className={cn(
					'flex min-w-0 flex-1 gap-3 border-b border-border/60 pr-3 group-last/row:border-b-0',
					below ? 'flex-col items-start py-3' : 'min-h-11 items-center py-1.5'
				)}
			>
				<div className={cn('min-w-0 flex-1', below && 'w-full')}>
					<div className="text-sm">{title}</div>
					{hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
				</div>
				{children}
			</div>
		</Root>
	);
}
