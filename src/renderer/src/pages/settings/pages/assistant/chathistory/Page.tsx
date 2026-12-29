import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArchiveRestore, FolderOpen, LoaderCircle, MoreHorizontal, Trash2 } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { AgentSessionCategory, AgentSessionSummary } from '@/lib/compat';
import { forgetDraft } from '@/pages/home/draft/forget';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../../components';
import { firstErrorMessage } from '../../../components/model-configuration-state';

function formatSessionDate(createdAtMs: number): string {
	return new Date(createdAtMs).toLocaleString();
}

interface ChatHistoryPageProps {
	readonly category?: Extract<AgentSessionCategory, 'task' | 'voice'>;
}

const ChatHistoryPage: React.FC<ChatHistoryPageProps> = ({ category }) => {
	const { t } = useTranslation();
	const { confirm, dialog } = useConfirmation();
	const [sessions, setSessions] = useState<AgentSessionSummary[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
	const [deletingAll, setDeletingAll] = useState(false);
	const [actionsOpen, setActionsOpen] = useState(false);
	const titleKey =
		category === 'voice'
			? 'settings.modelServices.voiceHistoryTitle'
			: category === 'task'
				? 'settings.cron.history.pageTitle'
				: 'settings.chatHistory.title';
	const descriptionKey =
		category === 'voice'
			? 'settings.modelServices.voiceHistoryDescription'
			: category === 'task'
				? 'settings.cron.history.pageDescription'
				: 'settings.chatHistory.description';
	const emptyTitleKey =
		category === 'voice'
			? 'settings.modelServices.voiceHistoryEmptyTitle'
			: category === 'task'
				? 'settings.cron.history.pageEmptyTitle'
				: 'settings.chatHistory.empty';
	const emptyDescriptionKey =
		category === 'voice'
			? 'settings.modelServices.voiceHistoryEmptyDescription'
			: category === 'task'
				? 'settings.cron.history.pageEmptyDescription'
				: 'settings.chatHistory.emptyDescription';

	const loadSessions = useCallback(async (): Promise<void> => {
		setLoading(true);
		setError(null);
		try {
			const nextSessions = await window.agent.listSessions(true);
			setSessions(category ? nextSessions.filter((session) => session.category === category) : nextSessions);
		} catch (loadError) {
			setError(firstErrorMessage(loadError, t('settings.chatHistory.errors.load')));
		} finally {
			setLoading(false);
		}
	}, [category, t]);

	useEffect(() => {
		void loadSessions();
	}, [loadSessions]);

	const handleDelete = async (session: AgentSessionSummary): Promise<void> => {
		const title = session.title.trim() || t('settings.chatHistory.untitled');
		if (!(await confirm({ title, description: t('settings.chatHistory.confirmDeleteSession', { title }) }))) return;
		setDeletingSessionId(session.id);
		setError(null);
		try {
			await window.agent.deleteSession(session.id);
			forgetDraft(session.id);
			setSessions((current) => current.filter((entry) => entry.id !== session.id));
		} catch (deleteError) {
			setError(firstErrorMessage(deleteError, t('settings.chatHistory.errors.delete')));
		} finally {
			setDeletingSessionId(null);
		}
	};

	const handleUnarchive = async (session: AgentSessionSummary): Promise<void> => {
		setError(null);
		try {
			await window.agent.archiveSession(session.id, false);
			setSessions((current) =>
				current.map((entry) => (entry.id === session.id ? { ...entry, archived: false } : entry))
			);
		} catch (unarchiveError) {
			setError(firstErrorMessage(unarchiveError, t('settings.chatHistory.errors.archive')));
		}
	};

	const handleDeleteAll = async (): Promise<void> => {
		const description = category
			? t('settings.chatHistory.confirmDeleteCount', { count: sessions.length })
			: t('settings.chatHistory.confirmDelete');
		if (!(await confirm({ title: t(titleKey), description }))) return;
		setActionsOpen(false);
		setDeletingAll(true);
		setError(null);
		try {
			await Promise.all(
				sessions.map((session) => window.agent.deleteSession(session.id).then(() => forgetDraft(session.id)))
			);
			setSessions([]);
		} catch (deleteError) {
			setError(firstErrorMessage(deleteError, t('settings.chatHistory.errors.delete')));
		} finally {
			setDeletingAll(false);
		}
	};

	const handleOpenFolder = async (): Promise<void> => {
		setActionsOpen(false);
		setError(null);
		try {
			await window.agent.openSessionsFolder();
		} catch (openFolderError) {
			setError(firstErrorMessage(openFolderError, t('settings.chatHistory.errors.openFolder')));
		}
	};

	const activeSessions = sessions.filter((session) => !session.archived);
	const archivedSessions = sessions.filter((session) => session.archived);

	const renderSession = (session: AgentSessionSummary): React.JSX.Element => {
		const title = session.title.trim() || t('settings.chatHistory.untitled');
		const isDeleting = deletingSessionId === session.id;
		return (
			<SettingsRow
				key={session.id}
				title={title}
				description={
					session.delegatedBy
						? `${t('settings.chatHistory.botTask', 'Bot task')} · ${formatSessionDate(session.createdAtMs)}`
						: [session.channel, formatSessionDate(session.createdAtMs)].filter(Boolean).join(' · ')
				}
				className="grid-cols-[minmax(0,1fr)_auto]"
				actionClassName="w-auto justify-end"
				actions={
					<div className="flex items-center gap-1">
						{session.archived && (
							<Button
								type="button"
								variant="outline"
								size="icon"
								className="size-8"
								disabled={deletingAll || deletingSessionId !== null}
								aria-label={`${t('settings.chatHistory.unarchive')} ${title}`}
								title={t('settings.chatHistory.unarchive')}
								onClick={() => void handleUnarchive(session)}
							>
								<ArchiveRestore className="size-3" />
							</Button>
						)}
						<Button
							type="button"
							variant="destructive"
							size="icon"
							className="size-8"
							disabled={deletingAll || deletingSessionId !== null}
							aria-label={t('settings.chatHistory.deleteSession', { title })}
							onClick={() => void handleDelete(session)}
						>
							{isDeleting ? (
								<LoaderCircle className="size-3 animate-spin" />
							) : (
								<Trash2 className="size-3" />
							)}
						</Button>
					</div>
				}
			/>
		);
	};

	const content = (
		<>
			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}

			<SettingsPanel>
				{loading ? (
					<SettingsLoadingRows rows={4} />
				) : activeSessions.length === 0 ? (
					<SettingsEmptyState
						title={t(emptyTitleKey)}
						description={t(emptyDescriptionKey)}
					/>
				) : (
					activeSessions.map(renderSession)
				)}
			</SettingsPanel>

			{archivedSessions.length > 0 && (
				<SettingsSection title={t('settings.chatHistory.archived')}>
					<SettingsPanel>{archivedSessions.map(renderSession)}</SettingsPanel>
				</SettingsSection>
			)}
		</>
	);

	return (
		<SettingsPageShell>
			{dialog}
			<SettingsPageHeader
				title={t(titleKey)}
				description={t(descriptionKey)}
				action={
					<Popover open={actionsOpen} onOpenChange={setActionsOpen}>
						<PopoverTrigger asChild>
							<Button variant="outline" size="icon-sm" aria-label={t('common.moreOptions')}>
								<MoreHorizontal className="size-3.5" />
							</Button>
						</PopoverTrigger>
						<PopoverContent align="end" collisionPadding={12} className="w-56 p-1">
							<div role="menu" aria-label={t('settings.chatHistory.actions')}>
								<button
									type="button"
									role="menuitem"
									disabled={deletingAll || deletingSessionId !== null}
									onClick={() => void handleOpenFolder()}
									className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent disabled:pointer-events-none disabled:opacity-50"
								>
									<FolderOpen className="size-3.5" />
									{t('settings.chatHistory.openFolder')}
								</button>
								<button
									type="button"
									role="menuitem"
									disabled={
										loading || sessions.length === 0 || deletingAll || deletingSessionId !== null
									}
									onClick={() => void handleDeleteAll()}
									className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-destructive outline-none hover:bg-destructive/10 focus-visible:bg-destructive/10 disabled:pointer-events-none disabled:opacity-50"
								>
									{deletingAll ? (
										<LoaderCircle className="size-3.5 animate-spin" />
									) : (
										<Trash2 className="size-3.5" />
									)}
									{deletingAll
										? t('settings.chatHistory.deleting')
										: t(category ? 'settings.chatHistory.clear' : 'settings.chatHistory.delete')}
								</button>
							</div>
						</PopoverContent>
					</Popover>
				}
			/>
			{content}
		</SettingsPageShell>
	);
};

export default ChatHistoryPage;
