import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function PromptInputField({
	children,
	header,
	controls,
	expanded,
	singleLine = false,
	className,
}: {
	readonly children: ReactNode;
	readonly header?: ReactNode;
	readonly controls?: ReactNode;
	readonly expanded: boolean;
	readonly singleLine?: boolean;
	readonly className?: string;
}): React.JSX.Element {
	return (
		<div
			data-slot="prompt-input-field"
			className={cn(
				'flex min-h-[98px] flex-col rounded-[16px] border border-border/60 dark:border-input bg-muted [--accent:color-mix(in_oklch,var(--foreground)_8%,var(--muted))] px-2 pb-2 pt-3 shadow-sm shadow-foreground/5 focus-within:ring-1 focus-within:ring-ring/25 transition-[min-height,padding] duration-150 ease-out motion-reduce:transition-none',
				expanded && 'min-h-32',
				singleLine && 'min-h-0 flex-row items-end py-1',
				className
			)}
		>
			<div className={cn('min-w-0 flex-1 px-2', singleLine && 'py-2')}>
				{header ? <div className="mb-2">{header}</div> : null}
				{children}
			</div>
			{singleLine ? <div className="shrink-0">{controls}</div> : controls}
		</div>
	);
}
