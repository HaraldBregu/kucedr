import { useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { ChevronDown, Pencil } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Rename } from './Rename';
import type { Last } from './Row';
import { useName } from './useName';

// The terminal page's title in the navigation bar: the name of the session shown, and of its terminal when it is split, which drops down the list of them all, and a pencil that renames the session.
export function Sessions({
	id,
	title,
	last,
	pane,
	open,
	onOpenChange,
	onRenamed,
	onClosed,
	children,
}: {
	readonly id: string;
	readonly title?: string;
	readonly last?: Last;
	// The terminal last used in a split session.
	readonly pane?: { readonly id: string; readonly title?: string; readonly last?: Last };
	readonly open: boolean;
	readonly onOpenChange: (open: boolean) => void;
	// The name given to the session, empty for none.
	readonly onRenamed: (name: string) => void;
	// The list is gone or the name given, and nothing else took the focus.
	readonly onClosed: () => void;
	readonly children: ReactNode;
}): ReactElement {
	const { t } = useTranslation();
	const session = useName(id, title, last);
	const terminal = useName(pane?.id ?? id, pane?.title, pane?.last);
	const name = pane ? `${session} / ${terminal}` : session;
	const label = t('terminal.sessions', 'Terminal sessions');

	const [renaming, setRenaming] = useState(false);

	if (renaming)
		return (
			<div className="w-64 min-w-0" style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
				<Rename
					name={session}
					title={title}
					className="px-0 font-medium"
					onRenamed={(next) => {
						setRenaming(false);
						onRenamed(next);
					}}
					onDone={onClosed}
				/>
			</div>
		);
	return (
		<Popover open={open} onOpenChange={onOpenChange}>
			<PopoverTrigger asChild>
				<button type="button" className="inline-flex min-w-0 items-center gap-1 font-medium" aria-label={`${label}: ${name}`}>
					<span className="truncate">{name}</span>
					<ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
				</button>
			</PopoverTrigger>
			<Button
				type="button"
				variant="ghost"
				size="icon-xs"
				className="-ml-2 shrink-0 text-muted-foreground"
				style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
				aria-label={`${t('common.rename', 'Rename')}: ${session}`}
				title={t('common.rename', 'Rename')}
				onClick={() => setRenaming(true)}
			>
				<Pencil className="size-3.5" aria-hidden="true" />
			</Button>
			<PopoverContent
				align="start"
				aria-label={label}
				className="max-h-[min(70vh,36rem)] w-80 overflow-y-auto rounded-xl p-1"
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					if (document.activeElement === document.body) onClosed();
				}}
			>
				{children}
			</PopoverContent>
		</Popover>
	);
}
