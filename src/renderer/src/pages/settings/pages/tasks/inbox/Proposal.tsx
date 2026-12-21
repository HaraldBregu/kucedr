import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type Proposal = NonNullable<Awaited<ReturnType<typeof window.tasks.inbox>>[number]['proposal']>;

const FILE_BATCH_SIZE = 50;

export function TaskInboxProposal({
	taskId,
	proposal,
	resolving,
	onResolve,
	onError,
}: {
	readonly taskId: string;
	readonly proposal: Proposal;
	readonly resolving: boolean;
	readonly onResolve: (action: 'acceptProposal' | 'discardProposal') => void;
	readonly onError: (message: string) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [visibleCount, setVisibleCount] = useState(FILE_BATCH_SIZE);
	const [opened, setOpened] = useState<{ path: string; diff: string } | null>(null);

	const inspect = async (path: string): Promise<void> => {
		if (opened?.path === path) return setOpened(null);
		try {
			setOpened({ path, diff: await window.tasks.inspectProposal(taskId, proposal.id, path) });
		} catch (caught) {
			onError(caught instanceof Error ? caught.message : String(caught));
		}
	};

	return (
		<div className="flex min-w-0 flex-col gap-2">
			<p className="text-xs font-medium">{t('settings.cron.proposal.title')}</p>
			<ul className="text-xs">
				{proposal.files.slice(0, visibleCount).map((file) => (
					<li key={file.path} className="flex min-w-0 flex-wrap items-center gap-2">
						<span className="min-w-0 break-all">
							{t(`settings.cron.proposal.${file.status}`)}: {file.path}
						</span>
						{file.skipped && <Badge variant="outline">{t('settings.cron.proposal.skipped')}</Badge>}
						{(proposal.state === 'pending' || file.skipped) && (
							<Button
								type="button"
								variant="link"
								size="xs"
								aria-expanded={opened?.path === file.path}
								onClick={() => void inspect(file.path)}
							>
								{t(`settings.cron.proposal.${opened?.path === file.path ? 'hide' : 'inspect'}`)}
							</Button>
						)}
					</li>
				))}
			</ul>
			<div className="flex flex-wrap items-center gap-2">
				<p className="text-xs text-muted-foreground">
					{t('settings.cron.proposal.shown', {
						shown: Math.min(visibleCount, proposal.files.length),
						total: proposal.files.length,
					})}
				</p>
				{visibleCount < proposal.files.length && (
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => setVisibleCount((current) => current + FILE_BATCH_SIZE)}
					>
						{t('settings.cron.proposal.more')}
					</Button>
				)}
			</div>
			{opened ? (
				<p className="break-all text-xs font-medium">{opened.path}</p>
			) : (
				proposal.truncated && (
					<p className="text-xs text-muted-foreground">{t('settings.cron.proposal.truncated')}</p>
				)
			)}
			<pre className="max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs">
				{opened ? opened.diff : proposal.diff}
			</pre>
			<p className="text-xs text-muted-foreground">{t('settings.cron.proposal.deletions')}</p>
			{proposal.state === 'pending' ? (
				<div className="flex gap-2">
					<Button type="button" size="sm" disabled={resolving} onClick={() => onResolve('acceptProposal')}>
						{t('settings.cron.proposal.accept')}
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={resolving}
						onClick={() => onResolve('discardProposal')}
					>
						{t('settings.cron.proposal.discard')}
					</Button>
				</div>
			) : (
				<p className="text-xs">
					{proposal.state === 'accepted'
						? t('settings.cron.proposal.accepted', {
								count: proposal.applied ?? 0,
								applied: proposal.applied ?? 0,
								skipped: proposal.skipped ?? 0,
							})
						: t('settings.cron.proposal.discarded')}
				</p>
			)}
			{proposal.state === 'accepted' && proposal.files.some((file) => file.skipped) && (
				<p className="text-xs text-muted-foreground">{t('settings.cron.proposal.kept')}</p>
			)}
		</div>
	);
}
