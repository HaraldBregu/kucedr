import type { MouseEvent, ReactElement, ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

// A titled card of bot settings rows; the title folds it away, remembered by id. Dense: no card and no side padding, for the bots window sidebar.
export function BotSection({ id, title, action, dense, bare, onContextMenu, children }: { readonly id: string; readonly title: ReactNode; readonly action?: ReactNode; readonly dense?: boolean; readonly bare?: boolean; readonly onContextMenu?: (event: MouseEvent) => void; readonly children: ReactNode }): ReactElement {
	return (
		<Collapsible
			defaultOpen={localStorage.getItem(`bot-section-${id}`) !== '0'}
			onOpenChange={(open) => localStorage.setItem(`bot-section-${id}`, open ? '1' : '0')}
			render={<section className="flex flex-col" />}
		>
			{/* ponytail: not a native button, so the form's disabled fieldset does not stop folding. */}
			<CollapsibleTrigger
				nativeButton={false}
				render={<h3 />}
				onContextMenu={onContextMenu}
				className={cn('group/section flex h-8 cursor-default items-center justify-between rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring', !dense && 'px-3')}
			>
				{title}
				<span className="flex items-center gap-1">
					{action && (
						<span onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
							{action}
						</span>
					)}
					<ChevronDown className="size-4 -rotate-90 transition-transform group-data-[panel-open]/section:rotate-0" aria-hidden="true" />
				</span>
			</CollapsibleTrigger>
			<CollapsibleContent>
				<div className={cn(!dense && !bare && 'overflow-hidden rounded-xl bg-muted/50')}>{children}</div>
			</CollapsibleContent>
		</Collapsible>
	);
}
