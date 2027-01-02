import { useState, type ReactElement } from 'react';
import { Folder as FolderIcon, X } from '@kucedr/icons';
import { BotRow } from '@/pages/home/bots/Row';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { Button } from '@/components/ui/button';

// The folder the bot works in, and its terminal starts in, changed in place; without one it works in the workspace files.
export function Folder({ bot, onSaved }: { readonly bot: Bot; readonly onSaved: (bot: Bot) => void }): ReactElement {
	const { t } = useTranslation();
	const [error, setError] = useState('');
	const fail = (reason: unknown): void => setError(reason instanceof Error ? reason.message : String(reason));
	const save = (folder?: string): void => {
		setError('');
		void window.bots
			.update(bot.id, { ...bot, folder }, { fields: ['folder'] })
			.then(onSaved)
			.catch(fail);
	};

	return (
		<BotRow
			stack
			icon={FolderIcon}
			title={<span title={t('bots.folderHint', 'The folder the bot works in. Without one it works in the workspace files.')}>{t('bots.folder', 'Folder')}</span>}
			hint={error && <span role="alert" className="text-destructive">{error}</span>}
		>
			<Button
				type="button"
				variant="ghost"
				size="sm"
				title={bot.folder}
				className="min-w-0 max-w-full font-normal text-muted-foreground @[320px]:max-w-[55%] @max-[320px]:not-last:max-w-[calc(100%-2rem)]"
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
		</BotRow>
	);
}
