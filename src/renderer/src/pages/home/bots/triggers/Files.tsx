import { useState, type ReactElement } from 'react';
import { FolderOpen } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { BOT_FOLDER_MAX, type BotTrigger } from '@shared/bot';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BotRow } from '../Row';

// A background task that starts when files change: the folder it watches, typed or picked in the one the bot works in. root: the
// bot's own folder; the workspace files when left out.
export function FilesTrigger({
	trigger,
	root,
	onChange,
}: {
	readonly trigger: Extract<BotTrigger, { kind: 'files' }>;
	readonly root?: string;
	readonly onChange: (trigger: BotTrigger) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [error, setError] = useState('');
	const pick = (): void => {
		setError('');
		void window.bots
			.folder(root)
			.then((folder) => folder !== undefined && onChange({ kind: 'files', folder }))
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};
	return (
		<BotRow
			title={t('bots.triggerFolder', 'Folder')}
			hint={
				error ||
				t('bots.triggerFilesHint', 'A folder inside the one the task works in; leave it empty for all of it. The task starts once the folder has been quiet for 30 seconds, at most every 5 minutes.')
			}
			below
		>
			<div className="relative w-full">
				<Input
					value={trigger.folder}
					maxLength={BOT_FOLDER_MAX}
					onChange={(event) => onChange({ kind: 'files', folder: event.target.value })}
					placeholder="inbox"
					aria-label={t('bots.triggerFolder', 'Folder')}
					className="pr-10 focus-visible:outline-none!"
				/>
				<div className="absolute inset-y-0 right-1.5 z-10 flex items-center">
					<Button type="button" variant="ghost" size="icon-sm" aria-label={t('bots.chooseFolder', 'Choose a folder')} title={t('bots.chooseFolder', 'Choose a folder')} onClick={pick}>
						<FolderOpen />
					</Button>
				</div>
			</div>
		</BotRow>
	);
}
