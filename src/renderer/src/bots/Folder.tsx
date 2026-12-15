import { useState, type ReactElement } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { Button } from '@/components/ui/button';

// The folder the bot works in, and its terminal starts in, changed in place; without one it works in the workspace files.
export function Folder({ bot, onSaved }: { readonly bot: Bot; readonly onSaved: (bot: Bot) => void }): ReactElement {
	const { t } = useTranslation();
	const [error, setError] = useState('');
	const fail = (reason: unknown): void => setError(reason instanceof Error ? reason.message : String(reason));
	const save = (folder?: string): void => {
		const { id, createdAt: _createdAt, workspace: _workspace, status: _status, runs: _runs, folder: _folder, ...rest } = bot;
		setError('');
		void window.bots
			.update(id, { ...rest, ...(folder ? { folder } : {}) })
			.then(onSaved)
			.catch(fail);
	};

	return (
		<div className="min-w-0">
			<div className="text-xs text-muted-foreground" title={t('bots.folderHint', 'The folder the bot works in. Without one it works in the workspace files.')}>
				{t('bots.folder', 'Folder')}
			</div>
			<div className="-ml-2 flex min-w-0 items-center pt-0.5">
				<Button
					type="button"
					variant="ghost"
					size="sm"
					title={bot.folder}
					className="min-w-0 max-w-full px-2 font-normal text-muted-foreground hover:text-foreground"
					onClick={() =>
						void window.bots
							.directory()
							.then((picked) => picked && save(picked))
							.catch(fail)
					}
				>
					<span className="truncate">{bot.folder ? (bot.folder.split(/[\\/]/).filter(Boolean).pop() ?? bot.folder) : t('bots.folderWorkspace', 'Workspace')}</span>
				</Button>
				{bot.folder && (
					<Button type="button" variant="ghost" size="icon-sm" aria-label={t('bots.folderClear', 'Use the workspace')} title={t('bots.folderClear', 'Use the workspace')} onClick={() => save()}>
						<X />
					</Button>
				)}
			</div>
			{error && (
				<p role="alert" className="pt-1 text-xs text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}
