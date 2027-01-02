import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Inbox } from '@kucedr/icons';
import { formatDuration } from '@/components/prompt-kit/duration';
import { useChatSession } from '@/contexts/chat-session';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
} from '../../../components';
import { describeSpend } from '../spend';
import { TaskInboxProposal } from './Proposal';
import { APP_EVENTS } from '@/lib/events';

type Report = Awaited<ReturnType<typeof window.tasks.inbox>>[number];

const TaskInboxPage: React.FC = () => {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const chat = useChatSession();
	const [reports, setReports] = useState<Report[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [resolving, setResolving] = useState(false);
	const unread = reports.filter((report) => report.read === false);

	const load = useCallback(
		(): Promise<void> =>
			window.tasks
				.inbox()
				.then(setReports)
				.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)))
				.finally(() => setLoading(false)),
		[]
	);

	useEffect(() => {
		void load();
	}, [load]);

	const markRead = async (taskIds: string[], at?: string): Promise<void> => {
		setError(null);
		try {
			await Promise.all(taskIds.map((taskId) => window.tasks.markRead(taskId, at)));
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		}
		await load();
	};
	const resolve = async (
		report: Report,
		proposal: NonNullable<Report['proposal']>,
		action: 'acceptProposal' | 'discardProposal'
	): Promise<void> => {
		setError(null);
		setResolving(true);
		try {
			if (action === 'discardProposal') await window.tasks.discardProposal(report.taskId, proposal.id);
			else {
				const result = await window.tasks.acceptProposal(report.taskId, proposal.id, proposal.digest ?? '');
				if (result.state === 'pending') setError(t('settings.cron.proposal.changed'));
			}
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		}
		await load();
		setResolving(false);
	};
	const openChat = (sessionId: string): void => {
		chat.setSessionId(sessionId);
		navigate('/home');
		window.dispatchEvent(new Event(APP_EVENTS.showChat));
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.cron.inbox.pageTitle')}
				description={t('settings.cron.inbox.pageDescription')}
				action={
					<Button
						variant="outline"
						size="sm"
						disabled={unread.length === 0}
						onClick={() => void markRead([...new Set(unread.map((report) => report.taskId))])}
					>
						{t('settings.cron.inbox.markAllRead')}
					</Button>
				}
			/>
			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}
			<SettingsPanel>
				{loading ? (
					<SettingsLoadingRows rows={3} />
				) : reports.length === 0 ? (
					<SettingsEmptyState
						icon={Inbox}
						title={t('settings.cron.inbox.emptyTitle')}
						description={t('settings.cron.inbox.emptyDescription')}
					/>
				) : (
					reports.map((report) => (
						<div
							key={`${report.taskId}:${report.at}`}
							className="flex min-w-0 flex-col gap-2 border-b border-border/60 px-5 py-4 last:border-b-0"
						>
							<div className="flex min-w-0 flex-wrap items-center gap-2">
								<p className="min-w-0 flex-1 truncate text-sm font-medium">{report.name}</p>
								{report.read === false && <Badge>{t('settings.cron.inbox.unread')}</Badge>}
								{report.stopped ? (
									<Badge variant="destructive">
										{t(
											report.stopped === 'month'
												? 'settings.cron.inbox.stoppedMonth'
												: 'settings.cron.inbox.stopped'
										)}
									</Badge>
								) : report.cancelled ? (
									<Badge variant="outline">{t('settings.cron.history.stopped')}</Badge>
								) : report.error ? (
									<Badge variant="destructive">{t('settings.cron.history.failed')}</Badge>
								) : (
									<Badge variant="secondary">{t('settings.cron.history.succeeded')}</Badge>
								)}
								<time className="text-xs text-muted-foreground" dateTime={report.at}>
									{new Date(report.at).toLocaleString()}
								</time>
							</div>
							<p className="text-xs text-muted-foreground">
								{[
									report.trigger ? t(`settings.cron.inbox.${report.trigger}`) : '',
									report.durationMs === undefined
										? ''
										: t('settings.cron.inbox.took', { duration: formatDuration(report.durationMs) }),
									report.usage
										? describeSpend(report.usage, t, i18n.language)
										: t('settings.cron.ceilings.heldUnknownBadge'),
								]
									.filter(Boolean)
									.join(' · ')}
							</p>
							{report.error && <p className="text-xs break-words text-destructive">{report.error}</p>}
							<p className="line-clamp-6 whitespace-pre-wrap break-words text-xs leading-5 text-foreground">
								{report.report || t('settings.cron.inbox.noReport')}
							</p>
							{report.proposal && (
								<TaskInboxProposal
									key={report.proposal.digest}
									taskId={report.taskId}
									proposal={report.proposal}
									resolving={resolving}
									onResolve={(action) => void resolve(report, report.proposal!, action)}
									onError={setError}
								/>
							)}
							<div className="flex flex-wrap gap-2">
								{report.sessionId && (
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => report.sessionId && openChat(report.sessionId)}
									>
										{t('settings.cron.history.openChat')}
									</Button>
								)}
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => navigate(`/settings/tasks/${encodeURIComponent(report.taskId)}/detail`)}
								>
									{t('settings.cron.inbox.openTask')}
								</Button>
								{report.read === false && (
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => void markRead([report.taskId], report.at)}
									>
										{t('settings.cron.inbox.markRead')}
									</Button>
								)}
							</div>
						</div>
					))
				)}
			</SettingsPanel>
		</SettingsPageShell>
	);
};

export default TaskInboxPage;
