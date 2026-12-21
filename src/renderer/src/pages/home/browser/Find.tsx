import { useEffect, useEffectEvent, type ReactElement, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import type { BrowserPaneTab } from '../../../../../shared/browser';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function BrowserFind({
	field,
	text,
	found,
	onText,
	onFind,
	onClose,
}: {
	readonly field: RefObject<HTMLInputElement | null>;
	readonly text: string;
	readonly found: BrowserPaneTab['found'];
	readonly onText: (text: string) => void;
	readonly onFind: (text: string, back?: boolean) => void;
	readonly onClose: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const start = useEffectEvent(() => onFind(text));
	const stop = useEffectEvent(() => onFind(''));
	useEffect(() => {
		start();
		return () => stop();
	}, []);
	const matches = text ? (found?.matches ?? 0) : 0;
	const actions = [
		{ label: t('settings.shortcuts.keys.browserFindPrevious'), icon: ChevronUp, disabled: !matches, run: () => onFind(text, true) },
		{ label: t('settings.shortcuts.keys.browserFindNext'), icon: ChevronDown, disabled: !matches, run: () => onFind(text) },
		{ label: t('browserPane.find.close'), icon: X, disabled: false, run: onClose },
	];
	return (
		<div role="search" className="flex shrink-0 items-center gap-1 border-b bg-muted/50 px-3 py-1.5">
			<div className="relative min-w-0 flex-1">
				<Search className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
				<Input
					ref={field}
					autoFocus
					value={text}
					aria-label={t('settings.shortcuts.keys.browserFind')}
					placeholder={t('settings.shortcuts.keys.browserFind')}
					spellCheck={false}
					className="h-7 pr-16 pl-8 text-xs md:text-xs"
					onFocus={(event) => event.target.select()}
					onChange={(event) => onText(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === 'Enter') onFind(text, event.shiftKey);
						else if (event.key === 'Escape') onClose();
						else return;
						event.preventDefault();
					}}
				/>
				{text ? (
					<span role="status" className="pointer-events-none absolute inset-y-0 right-2.5 z-10 flex items-center text-xs tabular-nums text-muted-foreground">
						{found?.active ?? 0}/{matches}
					</span>
				) : null}
			</div>
			{actions.map(({ label, icon: Icon, disabled, run }) => (
				<Button key={label} type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} disabled={disabled} onClick={run}>
					<Icon />
				</Button>
			))}
		</div>
	);
}
