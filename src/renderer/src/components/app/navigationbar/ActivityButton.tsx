import { useEffect, useState } from 'react';
import { Activity, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { CodingActivitySession } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useChatSession } from '@/contexts/chat-session';
import { useActivity } from '@/hooks/activity';
import { ActivityStatus } from './ActivityStatus';

// Background work: spins while a coding agent runs, and holds its requests and sessions.
export function ActivityButton(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { setSessionId } = useChatSession();
	const { sessions, approvals } = useActivity();
	const [open, setOpen] = useState(false);
	const title = t('activity.title');
	const live = (session: CodingActivitySession): boolean =>
		session.status === 'running' || session.status === 'waiting';

	useEffect(() => {
		const show = (): void => setOpen(true);
		window.addEventListener('kucedr:open-activity', show);
		return () => window.removeEventListener('kucedr:open-activity', show);
	}, []);

	const openChat = (session: CodingActivitySession): void => {
		setOpen(false);
		setSessionId(session.chatId);
		navigate('/home');
		window.dispatchEvent(new Event('kucedr:show-chat'));
	};

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<Tooltip>
				<TooltipTrigger
					render={
						<PopoverTrigger asChild>
							<Button type="button" variant="ghost" size="icon" className="relative size-8 rounded-full" aria-label={title}>
								{sessions.some(live) ? (
									<Loader2 strokeWidth={1.8} className="animate-spin" />
								) : (
									<Activity strokeWidth={1.8} />
								)}
								{approvals.length > 0 && (
									<span aria-hidden="true" className="absolute right-1 top-1 size-2 rounded-full bg-amber-500" />
								)}
							</Button>
						</PopoverTrigger>
					}
				/>
				<TooltipContent side="bottom">{title}</TooltipContent>
			</Tooltip>
			<PopoverContent align="end" className="flex max-h-[70vh] w-96 flex-col gap-1 overflow-y-auto p-2">
				{approvals.length > 0 && (
					<section className="flex flex-col gap-1 border-b pb-2">
						<p className="px-2 py-1 text-xs font-medium text-muted-foreground">{t('activity.needsYou')}</p>
						{approvals.map((approval) => (
							<div key={approval.requestId} className="flex flex-col gap-2 rounded-md bg-muted/50 px-2 py-2">
								<div className="min-w-0 text-sm">
									<p className="break-words">{approval.summary}</p>
									<p className="truncate text-xs text-muted-foreground">
										{[approval.harness, approval.toolName, approval.folder].filter(Boolean).join(' · ')}
									</p>
								</div>
								<div className="flex justify-end gap-2">
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => void window.coder.respondActivity(approval.requestId, false)}
									>
										{t('activity.deny')}
									</Button>
									<Button type="button" size="sm" onClick={() => void window.coder.respondActivity(approval.requestId, true)}>
										{t('activity.allow')}
									</Button>
								</div>
							</div>
						))}
					</section>
				)}
				<p className="px-2 py-1 text-xs font-medium text-muted-foreground">{title}</p>
				{sessions.length === 0 ? (
					<p className="px-2 py-3 text-sm text-muted-foreground">{t('activity.empty')}</p>
				) : (
					sessions.map((session) => (
						<div key={session.id} className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent/50">
							<ActivityStatus status={session.status} />
							<div className="min-w-0 flex-1">
								<p className="truncate">{session.task}</p>
								<p className="truncate text-xs text-muted-foreground">
									{[t(`activity.status.${session.status}`), session.harness, session.error ?? session.lastEvent]
										.filter(Boolean)
										.join(' · ')}
								</p>
							</div>
							<Button type="button" variant="ghost" size="xs" onClick={() => openChat(session)}>
								{t('activity.openChat')}
							</Button>
							{live(session) && (
								<Button type="button" variant="outline" size="xs" onClick={() => void window.coder.stopActivity(session.id)}>
									{t('activity.stop')}
								</Button>
							)}
						</div>
					))
				)}
			</PopoverContent>
		</Popover>
	);
}
