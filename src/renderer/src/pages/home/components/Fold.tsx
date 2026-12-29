import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { ChevronDown } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// A message taller than this folds to its first lines (max-h-40), with a button that shows it whole and folds it back.
const LONG = 240;

export function Fold({ end, className, children }: { readonly end?: boolean; readonly className?: string; readonly children: ReactNode }): ReactElement {
	const { t } = useTranslation();
	const inner = useRef<HTMLDivElement>(null);
	const [long, setLong] = useState(false);
	const [open, setOpen] = useState(false);
	useEffect(() => {
		const element = inner.current;
		if (!element) return;
		const observer = new ResizeObserver(() => setLong(element.offsetHeight > LONG));
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	const folded = long && !open;
	return (
		<div data-slot="message-fold" className={cn('flex min-w-0 flex-col', end ? 'items-end' : 'items-start', className)}>
			<div className={cn('w-full', folded && 'max-h-40 overflow-hidden mask-b-from-40%')}>
				<div ref={inner}>{children}</div>
			</div>
			{long && (
				<Button type="button" variant="ghost" size="sm" className="text-muted-foreground" aria-expanded={open} onClick={() => setOpen(!open)}>
					{open ? t('chat.message.showLess', 'Show less') : t('chat.message.showMore', 'Show more')}
					<ChevronDown className={cn('transition-transform', open && 'rotate-180')} aria-hidden="true" />
				</Button>
			)}
		</div>
	);
}
