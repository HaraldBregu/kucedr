import type { MouseEvent, ReactElement, ReactNode } from 'react';
import { ChevronDown } from '@kucedr/icons';
import { cn } from '@/lib/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

// A titled card of bot settings rows; the title folds it away, remembered by id. Dense: no card and no side padding, for the bots window sidebar.
// Closed: folded until first opened.
export function BotSection({ id, title, count, action, dense, bare, closed, onContextMenu, children }: { readonly id: string; readonly title: ReactNode; readonly count?: number; readonly action?: ReactNode; readonly dense?: boolean; readonly bare?: boolean; readonly closed?: boolean; readonly onContextMenu?: (event: MouseEvent) => void; readonly children: ReactNode }): ReactElement {
	return (
		<Collapsible
			defaultOpen={(localStorage.getItem(`bot-section-${id}`) ?? (closed ? '0' : '1')) !== '0'}
			onOpenChange={(open) => localStorage.setItem(`bot-section-${id}`, open ? '1' : '0')}
			render={<section className="flex flex-col" />}
		>
			<div className={cn('relative flex items-center gap-1', dense ? 'pr-5' : 'pr-8 pl-3')} onContextMenu={onContextMenu}>
				<CollapsibleTrigger
					nativeButton={false}
					render={<h3 />}
					className="group/section flex min-h-8 min-w-0 flex-1 cursor-default items-center gap-1.5 rounded-md text-left text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
				>
					{title}
					{count !== undefined && <span className="text-xs font-normal tabular-nums">{count}</span>}
					<ChevronDown className={cn('absolute top-1/2 size-3.5 -translate-y-1/2 -rotate-90 transition-transform group-data-[panel-open]/section:rotate-0', dense ? 'right-0' : 'right-3')} aria-hidden="true" />
				</CollapsibleTrigger>
				{action}
			</div>
			<CollapsibleContent className={cn(dense && '-mx-1.5 px-1.5')}>
				<div className={cn(!dense && !bare && 'overflow-hidden rounded-xl bg-muted/50')}>{children}</div>
			</CollapsibleContent>
		</Collapsible>
	);
}
