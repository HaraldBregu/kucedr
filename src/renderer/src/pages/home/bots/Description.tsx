import { useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// What a bot does, three lines at most until Show more opens the rest.
export function Description({ text }: { readonly text: string }): ReactElement {
	const { t } = useTranslation();
	const ref = useRef<HTMLParagraphElement>(null);
	const [open, setOpen] = useState(false);
	const [cut, setCut] = useState(false);
	useLayoutEffect(() => {
		const node = ref.current;
		if (!node || open) return;
		const measure = (): void => setCut(node.scrollHeight > node.clientHeight);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		return () => observer.disconnect();
	}, [text, open]);
	return (
		<div className="flex flex-col items-start gap-0.5">
			<p ref={ref} className={cn('wrap-anywhere whitespace-pre-line text-xs text-muted-foreground', !open && 'line-clamp-3')}>
				{text}
			</p>
			{(cut || open) && (
				<Button type="button" variant="link" size="xs" aria-expanded={open} className="h-auto px-0 text-muted-foreground hover:text-foreground" onClick={() => setOpen(!open)}>
					{open ? t('bots.showLess', 'Show less') : t('bots.showMore', 'Show more')}
				</Button>
			)}
		</div>
	);
}
