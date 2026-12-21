import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingActivityStatus } from '@shared/coding_types';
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
	actions,
}: {
	readonly status: CodingActivityStatus;
	readonly title: string;
	readonly mono?: boolean;
	readonly label?: boolean;
	readonly time?: string;
	readonly meta: ReactNode;
	readonly children?: ReactNode;
	readonly actions?: ReactNode;
}): React.JSX.Element {
	const { t, i18n } = useTranslation();
	return (
		<div className="flex min-w-0 gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-muted/50">
			<div className="pt-0.5">
				<ActivityStatus status={status} />
			</div>
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">
				<div className="flex min-w-0 items-start gap-2">
					<p
						className={cn(
							'min-w-0 flex-1 line-clamp-2 break-words',
							mono ? 'font-mono text-xs break-all' : 'text-13 font-medium'
						)}
					>
						{title}
					</p>
					{time && (
						<time
							dateTime={time}
							title={new Date(time).toLocaleString()}
							className="shrink-0 pt-px text-xs text-muted-foreground tabular-nums"
						>
							{ago(Date.parse(time), i18n.language)}
						</time>
					)}
				</div>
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
				{actions && <div className="-ml-1.5 mt-1 flex flex-wrap items-center gap-0.5">{actions}</div>}
			</div>
		</div>
	);
}
