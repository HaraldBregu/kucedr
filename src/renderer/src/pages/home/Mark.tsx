import { memo } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export const Mark = memo(function Mark({
	id,
	title,
	response,
	index,
	active,
	width,
	onHover,
	onOpen,
}: {
	readonly id: string;
	readonly title: string;
	readonly response: string;
	readonly index: number;
	readonly active: boolean;
	readonly width: string;
	readonly onHover: (index: number) => void;
	readonly onOpen: (id: string) => void;
}): React.JSX.Element {
	return (
		<Tooltip>
			<TooltipTrigger
				delay={0}
				render={
					<button
						type="button"
						aria-label={title}
						aria-current={active ? 'location' : undefined}
						onMouseEnter={() => onHover(index)}
						className="group flex h-2 w-11 items-center rounded-sm px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
						onClick={() => onOpen(id)}
					>
						<span
							aria-hidden
							className={cn(
								'h-0.5 shrink-0 rounded-full transition-[width,background-color] duration-150 motion-reduce:transition-none group-hover:bg-foreground group-focus-visible:bg-foreground',
								active ? 'bg-foreground' : 'bg-muted-foreground/30',
								width
							)}
						/>
					</button>
				}
			/>
			<TooltipContent
				side="right"
				sideOffset={8}
				showArrow={false}
				className="block w-80 max-w-[calc(100vw-4rem)] rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
			>
				<p className="line-clamp-2 font-medium">{title}</p>
				{response && <p className="mt-1 line-clamp-3 text-muted-foreground">{response}</p>}
			</TooltipContent>
		</Tooltip>
	);
});
