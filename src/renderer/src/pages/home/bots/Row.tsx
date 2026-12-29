import type { KeyboardEvent, MouseEvent, ReactElement, ReactNode } from 'react';
import type { IconComponent } from '@kucedr/icons';
import { cn } from '@/lib/utils';

// A bot settings row: icon, title and hint, with the control on the right or, when below, under the title.
export function BotRow({
	icon: Icon,
	title,
	hint,
	below,
	stack,
	children,
	onClick,
	onContextMenu,
	onKeyDown,
	expanded,
	selected,
	current,
	dense,
}: {
	readonly icon?: IconComponent;
	readonly title: ReactNode;
	readonly hint?: ReactNode;
	readonly below?: boolean;
	readonly stack?: boolean;
	readonly children?: ReactNode;
	readonly onClick?: (event: MouseEvent) => void;
	readonly onContextMenu?: (event: MouseEvent) => void;
	readonly onKeyDown?: (event: KeyboardEvent) => void;
	readonly expanded?: boolean;
	readonly selected?: boolean;
	readonly current?: boolean;
	// No side padding of its own, for the bots window sidebar, whose container pads it.
	readonly dense?: boolean;
}): ReactElement {
	const Root = onClick ? 'button' : 'div';
	const note = hint && <p className="text-xs text-muted-foreground">{hint}</p>;
	return (
		<Root
			type={onClick ? 'button' : undefined}
			data-slot="bot-row"
			onClick={onClick}
			onContextMenu={onContextMenu}
			onKeyDown={onKeyDown}
			aria-expanded={expanded}
			aria-pressed={selected || undefined}
			aria-current={current || undefined}
			className={cn('group/row flex w-full gap-3 text-left', dense ? 'rounded-md' : 'pl-3', onClick && 'rounded-lg outline-none hover:bg-muted focus-visible:bg-muted', selected && 'bg-muted ring-1 ring-inset ring-ring', current && 'bg-sidebar-accent hover:bg-sidebar-accent')}
		>
			{Icon && <Icon className="mt-3.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
			{below ? (
				<div className={cn('flex min-w-0 flex-1 flex-col items-start gap-3 border-b border-border/60 py-3 group-last/row:border-b-0', !dense && 'pr-3')}>
					<div className="w-full">
						<div className="text-sm">{title}</div>
						{note}
					</div>
					{children}
				</div>
			) : (
				<div className={cn('min-w-0 flex-1 border-b border-border/60 py-1.5 group-last/row:border-b-0', !dense && 'pr-3', hint && 'pb-3')}>
					<div className={cn('flex min-h-8 items-center gap-3', stack && '@max-[320px]:flex-wrap @max-[320px]:gap-0')}>
						<div className={cn('min-w-0 flex-1 wrap-anywhere text-sm', stack && '@max-[320px]:flex-none @max-[320px]:basis-full @max-[320px]:pt-1.5')}>{title}</div>
						{children}
					</div>
					{note}
				</div>
			)}
		</Root>
	);
}
