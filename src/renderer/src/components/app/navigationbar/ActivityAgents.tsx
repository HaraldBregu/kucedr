import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingActivitySession } from '@shared/coding_types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { codingUsage } from '@/pages/home/components/usage';
import { ActivityStatus } from './ActivityStatus';

// The coding-agent sessions of every workspace, newest first, each with the user's controls over it.
export function ActivityAgents({
	sessions,
	onOpenChat,
	onDetails,
}: {
	readonly sessions: readonly CodingActivitySession[];
	readonly onOpenChat: (session: CodingActivitySession) => void;
	readonly onDetails: (session: CodingActivitySession) => void;
}): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const [error, setError] = useState('');
	const run = (action: Promise<unknown>): void => {
		setError('');
		void action.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};

	if (sessions.length === 0) return <p className="px-2 py-3 text-sm text-muted-foreground">{t('activity.empty')}</p>;
	return (
		<div className="flex flex-col gap-2">
			{error ? (
				<p role="alert" className="px-2 text-xs text-destructive">
					{error}
				</p>
			) : null}
			{sessions.map((session) => {
				const live = session.status === 'running' || session.status === 'waiting' || session.status === 'queued';
				const ahead = session.waitsFor
					? (sessions.find((other) => other.id === session.waitsFor)?.task ?? session.waitsFor)
					: undefined;
				return (
					<div key={session.id} className="flex min-w-0 gap-3 rounded-lg border bg-card px-3 py-3 text-sm">
						<div className="pt-0.5">
							<ActivityStatus status={session.status} />
						</div>
						<div className="flex min-w-0 flex-1 flex-col gap-1.5">
							<p className="line-clamp-2 font-medium break-words">{session.task}</p>
							<div className="flex flex-wrap items-center gap-1.5 text-xs">
								<Badge variant={session.status === 'failed' ? 'destructive' : 'outline'}>
									{t(`activity.status.${session.status}`)}
								</Badge>
								<span className="text-muted-foreground">
									{[session.harness, session.model, codingUsage(session, t, i18n.language)].filter(Boolean).join(' · ')}
								</span>
							</div>
							<p className="truncate text-xs text-muted-foreground" title={session.folder}>
								{session.folder}
							</p>
							<p className="text-xs text-muted-foreground">
								{[
									t('activity.started', { time: new Date(session.startedAt).toLocaleString() }),
									session.changedFiles.length ? t('activity.changedFiles', { count: session.changedFiles.length }) : '',
									live && session.lastEventAt
										? t('activity.lastActivity', { time: new Date(session.lastEventAt).toLocaleTimeString() })
										: '',
								]
									.filter(Boolean)
									.join(' · ')}
							</p>
							{ahead && <p className="line-clamp-1 text-xs text-muted-foreground">{t('activity.waitsFor', { task: ahead })}</p>}
							{(session.error ?? session.lastEvent) && (
								<p
									className={cn(
										'line-clamp-2 text-xs break-words',
										session.error ? 'text-destructive' : 'text-muted-foreground'
									)}
								>
									{session.error ?? session.lastEvent}
								</p>
							)}
							<div className="mt-1 flex flex-wrap gap-2">
								{session.chatId && (
									<Button type="button" variant="outline" size="sm" onClick={() => onOpenChat(session)}>
										{t('activity.openChat')}
									</Button>
								)}
								<Button type="button" variant="outline" size="sm" onClick={() => onDetails(session)}>
									{t('activity.details')}
								</Button>
								{live && (
									<Button type="button" variant="outline" size="sm" onClick={() => run(window.coder.stopActivity(session.id))}>
										{t('activity.stop')}
									</Button>
								)}
								{(session.status === 'cancelled' || session.status === 'failed') && (
									<Button type="button" variant="outline" size="sm" onClick={() => run(window.coder.resumeActivity(session.id))}>
										{t('activity.continue')}
									</Button>
								)}
								{!live && (
									<Button type="button" variant="outline" size="sm" onClick={() => run(window.coder.deleteActivity(session.id))}>
										{t('activity.delete')}
									</Button>
								)}
							</div>
						</div>
					</div>
				);
			})}
		</div>
	);
}
