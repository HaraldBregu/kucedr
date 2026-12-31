import { Suspense, useState, type ReactNode } from 'react';
import { ChevronDown } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { CodingActivityStatus } from '@shared/coding_types';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { ago } from '@/pages/home/bots/ago';
import { ActivityStatus } from './ActivityStatus';

// One line of background work: status, title, when, a meta line, extra lines and small actions.
export function ActivityRow({
	status,
	title,
	mono,
	label = true,
	time,
	meta,
	children,
	brief,
	details,
	actions,
}: {
	readonly status: CodingActivityStatus;
	readonly title: string;
	readonly mono?: boolean;
	readonly label?: boolean;
	readonly time?: string;
	readonly meta: ReactNode;
	readonly children?: ReactNode;
	readonly brief?: ReactNode;
	readonly details?: ReactNode;
	readonly actions?: ReactNode;
}): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const [open, setOpen] = useState(false);
	const head = (
		<>
			<span
				className={cn(
					'min-w-0 flex-1 line-clamp-2 break-words',
					mono ? 'font-mono text-xs break-all' : 'text-13 font-medium'
				)}
			>
				{title}
			</span>
			{time && (
				<time
					dateTime={time}
					title={new Date(time).toLocaleString()}
					className="shrink-0 pt-px text-xs text-muted-foreground tabular-nums"
				>
					{ago(Date.parse(time), i18n.language)}
				</time>
			)}
			{details && (
				<ChevronDown
					aria-hidden="true"
					className={cn('mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform', !open && '-rotate-90')}
				/>
			)}
		</>
	);
	return (
		<Collapsible
			open={open}
			onOpenChange={setOpen}
			render={<div className="flex min-w-0 gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-muted/50" />}
		>
			<div className="pt-0.5">
				<ActivityStatus status={status} />
			</div>
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">
				{details ? (
					<CollapsibleTrigger className="flex min-w-0 items-start gap-2 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
						{head}
					</CollapsibleTrigger>
				) : (
					<div className="flex min-w-0 items-start gap-2">{head}</div>
				)}
				<p className="line-clamp-2 text-xs break-words text-muted-foreground">
					{label && (
						<span
							className={cn(
								status === 'failed' && 'text-destructive',
								status === 'waiting' && 'text-amber-600 dark:text-amber-500'
							)}
						>
							{t(`activity.status.${status}`)}
						</span>
					)}
					{label && meta ? ' · ' : null}
					{meta}
				</p>
				{children}
				{!open && brief}
				{actions && <div className="-ml-1.5 mt-1 flex flex-wrap items-center gap-0.5">{actions}</div>}
				{details && (
					<CollapsibleContent>
						<Suspense fallback={<p className="mt-1.5 text-xs text-muted-foreground">{t('chat.coding.loading')}</p>}>
							{details}
						</Suspense>
					</CollapsibleContent>
				)}
			</div>
		</Collapsible>
	);
}
