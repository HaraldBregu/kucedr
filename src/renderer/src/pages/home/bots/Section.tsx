import type { ReactElement, ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

// A titled card of bot settings rows; the title folds it away.
export function BotSection({ title, children }: { readonly title: ReactNode; readonly children: ReactNode }): ReactElement {
	return (
		<Collapsible defaultOpen render={<section className="flex flex-col" />}>
			<CollapsibleTrigger className="group/section flex h-8 items-center justify-between rounded-md px-3 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
				<h3>{title}</h3>
				<ChevronDown className="size-4 transition-transform group-data-[panel-open]/section:rotate-0 -rotate-90" aria-hidden="true" />
			</CollapsibleTrigger>
			<CollapsibleContent>
				<div className="mt-1 overflow-hidden rounded-xl bg-muted/50">{children}</div>
			</CollapsibleContent>
		</Collapsible>
	);
}
