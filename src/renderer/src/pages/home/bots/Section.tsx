import type { ReactElement, ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

// A titled card of bot settings rows; the title folds it away.
export function BotSection({ title, action, children }: { readonly title: ReactNode; readonly action?: ReactNode; readonly children: ReactNode }): ReactElement {
	return (
		<Collapsible defaultOpen render={<section className="flex flex-col" />}>
			{/* ponytail: not a native button, so the form's disabled fieldset does not stop folding. */}
			<CollapsibleTrigger
				nativeButton={false}
				render={<h3 />}
				className="group/section flex h-8 cursor-default items-center justify-between rounded-md px-3 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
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
				<div className="overflow-hidden rounded-xl bg-muted/50">{children}</div>
			</CollapsibleContent>
		</Collapsible>
	);
}
