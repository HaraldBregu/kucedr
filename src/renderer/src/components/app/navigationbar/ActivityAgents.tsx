import { useState } from 'react';
import { Maximize2, MessageSquare, Play, Square, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CodingActivitySession } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { codingUsage } from '@/pages/home/components/usage';
import { ActivityRow } from './ActivityRow';
import { ActivitySection } from './ActivitySection';

// The coding-agent sessions of every workspace, newest first, each with the user's controls over it.
export function ActivityAgents({
	sessions,
	onOpenChat,
	onDetails,
}: {
	readonly sessions: readonly CodingActivitySession[];
	readonly onOpenChat: (session: CodingActivitySession) => void;
	readonly onDetails: (session: CodingActivitySession) => void;
}): React.JSX.Element | null {
	const { t, i18n } = useTranslation();
	const [error, setError] = useState('');
	const run = (action: Promise<unknown>): void => {
		setError('');
		void action.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};

	if (sessions.length === 0) return null;
	return (
		<ActivitySection title={t('activity.sections.agents')}>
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
					<ActivityRow
						key={session.id}
						status={session.status}
						title={session.task}
						time={live && session.lastEventAt ? session.lastEventAt : session.startedAt}
						meta={[
							session.harness,
							session.model,
							codingUsage(session, t, i18n.language),
							session.changedFiles.length ? t('activity.changedFiles', { count: session.changedFiles.length }) : '',
						]
							.filter(Boolean)
							.join(' · ')}
						actions={
							<>
								<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.details')} onClick={() => onDetails(session)}>
									<Maximize2 />
								</Button>
								{session.chatId && (
									<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.openChat')} onClick={() => onOpenChat(session)}>
										<MessageSquare />
									</Button>
								)}
								{live && (
									<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.stop')} onClick={() => run(window.coder.stopActivity(session.id))}>
										<Square />
									</Button>
								)}
								{(session.status === 'cancelled' || session.status === 'failed') && (
									<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.continue')} onClick={() => run(window.coder.resumeActivity(session.id))}>
										<Play />
									</Button>
								)}
								{!live && (
									<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.delete')} onClick={() => run(window.coder.deleteActivity(session.id))}>
										<Trash2 />
									</Button>
								)}
							</>
						}
					>
						<p className="truncate text-xs text-muted-foreground/80" title={session.folder}>
							{session.folder}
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
					</ActivityRow>
				);
			})}
		</ActivitySection>
	);
}
