import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingActivitySession } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Transcript } from '@/pages/home/components/Transcript';
import { codingUsage } from '@/pages/home/components/usage';

// One coding session in full: its log and changed files, a message to it, and stop, continue and delete.
export function ActivityDetails({
	session,
	onClose,
}: {
	readonly session: CodingActivitySession | undefined;
	readonly onClose: () => void;
}): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const [text, setText] = useState('');
	const [sending, setSending] = useState(false);
	const [error, setError] = useState('');
	const run = (action: Promise<unknown>): Promise<void> => {
		setError('');
		return action.then(
			() => undefined,
			(reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason))
		);
	};
	const live = session?.status === 'running' || session?.status === 'waiting' || session?.status === 'queued';

	return (
		<Dialog open={session !== undefined} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
				{session && (
					<>
						<DialogHeader>
							<DialogTitle className="line-clamp-2 pr-8 leading-snug">{session.task}</DialogTitle>
							<DialogDescription>
								{[
									session.harness,
									session.model,
									t(`activity.status.${session.status}`),
									codingUsage(session, t, i18n.language),
								]
									.filter(Boolean)
									.join(' · ')}
							</DialogDescription>
						</DialogHeader>
						<p className="truncate text-xs text-muted-foreground" title={session.folder}>
							{session.folder}
						</p>
						{session.changedFiles.length > 0 && (
							<div className="flex flex-col gap-1 text-xs">
								<p className="text-muted-foreground">
									{t('activity.changedFiles', { count: session.changedFiles.length })}
								</p>
								<ul className="max-h-24 overflow-y-auto font-mono">
									{session.changedFiles.map((file) => (
										<li key={file} className="truncate" title={file}>
											{file}
										</li>
									))}
								</ul>
							</div>
						)}
						{session.error && <p className="text-xs break-words text-destructive">{session.error}</p>}
						<div className="min-h-24 flex-1 overflow-y-auto rounded-md border pt-3">
							<Transcript session={session} />
						</div>
						{(live || !session.bot) && (
							<Textarea
								value={text}
								rows={2}
								placeholder={t('activity.message')}
								aria-label={t('activity.message')}
								onChange={(event) => setText(event.target.value)}
							/>
						)}
						{error ? (
							<p role="alert" className="text-xs text-destructive">
								{error}
							</p>
						) : null}
						<DialogFooter>
							{live ? (
								<Button type="button" variant="outline" onClick={() => void run(window.coder.stopActivity(session.id))}>
									{t('activity.stop')}
								</Button>
							) : (
								<Button
									type="button"
									variant="outline"
									onClick={() => void run(window.coder.deleteActivity(session.id).then(onClose))}
								>
									{t('activity.delete')}
								</Button>
							)}
							{!session.bot && (session.status === 'cancelled' || session.status === 'failed') && (
								<Button type="button" variant="outline" onClick={() => void run(window.coder.resumeActivity(session.id))}>
									{t('activity.continue')}
								</Button>
							)}
							{(live || !session.bot) && (
								<Button
									type="button"
									disabled={sending || !text.trim()}
									onClick={() => {
										setSending(true);
										void run(window.coder.sendActivity(session.id, text.trim()).then(() => setText(''))).finally(() =>
											setSending(false)
										);
									}}
								>
									{t('activity.send')}
								</Button>
							)}
						</DialogFooter>
					</>
				)}
			</DialogContent>
		</Dialog>
	);
}
