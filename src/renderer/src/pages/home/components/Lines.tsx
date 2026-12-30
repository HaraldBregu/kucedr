import type { ReactElement, ReactNode } from 'react';
import { ChevronRight } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

export function Lines({
	label,
	count,
	lines,
	open = false,
	mark,
}: {
	readonly label: string;
	readonly count: number;
	readonly lines: readonly { readonly id: string; readonly title: string }[];
	readonly open?: boolean;
	readonly mark?: (id: string) => ReactNode;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<Collapsible defaultOpen={open}>
			<CollapsibleTrigger render={<Button type="button" variant="ghost" size="xs" className="group -ml-1.5 gap-1 px-1.5 font-normal" />}>
				<ChevronRight aria-hidden="true" className="transition-transform group-data-panel-open:rotate-90" />
				{label}
			</CollapsibleTrigger>
			<CollapsibleContent className="max-h-24 overflow-y-auto">
				<ul className="pl-4 text-muted-foreground">
					{lines.map(({ id, title }) => <li key={id} className="flex items-center gap-1.5" title={title}>{mark?.(id)}<span className="min-w-0 truncate">{title}</span></li>)}
					{count > lines.length && <li>{t('chat.git.more', { count: count - lines.length })}</li>}
				</ul>
			</CollapsibleContent>
		</Collapsible>
	);
}
