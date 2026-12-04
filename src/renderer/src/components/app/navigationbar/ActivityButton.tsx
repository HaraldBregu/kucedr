import { useState } from 'react';
import { Activity, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useActivity } from '@/hooks/activity';
import { cn } from '@/lib/utils';
import { ActivityStatus } from '@/pages/activity/Status';

// Background work at a glance: spins while a coding agent runs, and lists the sessions.
export function ActivityButton(): React.JSX.Element {
	const { t } = useTranslation();
	const { sessions, approvals } = useActivity();
	const [open, setOpen] = useState(false);
	const title = t('activity.title');
	const running = sessions.some((session) => session.status === 'running' || session.status === 'waiting');

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<Tooltip>
				<TooltipTrigger
					render={
						<PopoverTrigger asChild>
							<Button type="button" variant="ghost" size="icon" className="relative size-8 rounded-full" aria-label={title}>
								{running ? <Loader2 strokeWidth={1.8} className="animate-spin" /> : <Activity strokeWidth={1.8} />}
								{approvals.length > 0 && (
									<span aria-hidden="true" className="absolute right-1 top-1 size-2 rounded-full bg-amber-500" />
								)}
							</Button>
						</PopoverTrigger>
					}
				/>
				<TooltipContent side="bottom">{title}</TooltipContent>
			</Tooltip>
			<PopoverContent align="end" className="flex w-80 flex-col gap-1 p-2">
				<p className="px-2 py-1 text-xs font-medium text-muted-foreground">{title}</p>
				<div className="max-h-72 overflow-y-auto">
					{sessions.length === 0 ? (
						<p className="px-2 py-3 text-sm text-muted-foreground">{t('activity.empty')}</p>
					) : (
						sessions.map((session) => {
							const waiting = approvals.filter((approval) => approval.session === session.id).length;
							return (
								<Link
									key={session.id}
									to={`/activity/${encodeURIComponent(session.id)}`}
									onClick={() => setOpen(false)}
									className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground"
								>
									<ActivityStatus status={session.status} />
									<span className="min-w-0 flex-1">
										<span className="block truncate">{session.task}</span>
										<span className="block truncate text-xs text-muted-foreground">
											{t(`activity.status.${session.status}`)} · {session.harness}
										</span>
									</span>
									{waiting > 0 && <Badge>{waiting}</Badge>}
								</Link>
							);
						})
					)}
				</div>
				<Link
					to="/activity"
					onClick={() => setOpen(false)}
					className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'mt-1')}
				>
					{t('activity.open')}
				</Link>
			</PopoverContent>
		</Popover>
	);
}
