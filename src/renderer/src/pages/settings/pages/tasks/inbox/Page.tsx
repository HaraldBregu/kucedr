import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Inbox } from 'lucide-react';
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

type Report = Awaited<ReturnType<typeof window.tasks.inbox>>[number];

const TaskInboxPage: React.FC = () => {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const chat = useChatSession();
	const [reports, setReports] = useState<Report[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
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
		proposalId: string,
		action: 'acceptProposal' | 'discardProposal'
	): Promise<void> => {
		setError(null);
		try {
			await window.tasks[action](report.taskId, proposalId);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		}
		await load();
	};
	const openChat = (sessionId: string): void => {
		chat.setSessionId(sessionId);
		navigate('/home');
		window.dispatchEvent(new Event('kucedr:show-chat'));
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
									<Badge variant="destructive">{t('settings.cron.inbox.stopped')}</Badge>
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
								<div className="flex min-w-0 flex-col gap-2">
									<p className="text-xs font-medium">{t('settings.cron.proposal.title')}</p>
									<ul className="text-xs">
										{report.proposal.files.map((file) => (
											<li key={file.path} className="break-all">
												{t(`settings.cron.proposal.${file.status}`)}: {file.path}
											</li>
										))}
									</ul>
									<pre className="max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs">
										{report.proposal.diff}
									</pre>
									<p className="text-xs text-muted-foreground">{t('settings.cron.proposal.deletions')}</p>
									{report.proposal.state === 'pending' ? (
										<div className="flex gap-2">
											<Button
												type="button"
												size="sm"
												onClick={() => void resolve(report, report.proposal!.id, 'acceptProposal')}
											>
												{t('settings.cron.proposal.accept')}
											</Button>
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() => void resolve(report, report.proposal!.id, 'discardProposal')}
											>
												{t('settings.cron.proposal.discard')}
											</Button>
										</div>
									) : (
										<p className="text-xs">
											{report.proposal.state === 'accepted'
												? t('settings.cron.proposal.accepted', {
														count: report.proposal.applied ?? 0,
														applied: report.proposal.applied ?? 0,
														skipped: report.proposal.skipped ?? 0,
													})
												: t('settings.cron.proposal.discarded')}
										</p>
									)}
								</div>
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
