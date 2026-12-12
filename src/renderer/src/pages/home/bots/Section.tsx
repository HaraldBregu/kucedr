import type { ReactElement, ReactNode } from 'react';

// A titled card of bot settings rows.
export function BotSection({ title, children }: { readonly title: ReactNode; readonly children: ReactNode }): ReactElement {
	return (
		<section className="flex flex-col gap-2">
			<h3 className="px-3 text-sm text-muted-foreground">{title}</h3>
			<div className="overflow-hidden rounded-xl bg-muted/50">{children}</div>
		</section>
	);
}
