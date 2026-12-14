import { useState, type ReactElement } from 'react';
import { FolderOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BotTrigger } from '@shared/bot';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BotRow } from '../Row';

// A background task that starts when files change: the folder it watches, typed or picked from the workspace files.
export function FilesTrigger({
	trigger,
	onChange,
}: {
	readonly trigger: Extract<BotTrigger, { kind: 'files' }>;
	readonly onChange: (trigger: BotTrigger) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [error, setError] = useState('');
	const pick = (): void => {
		setError('');
		void window.bots
			.folder()
			.then((folder) => folder !== undefined && onChange({ kind: 'files', folder }))
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};
	return (
		<BotRow
			title={t('bots.triggerFolder', 'Folder')}
			hint={
				error ||
				t('bots.triggerFilesHint', 'A folder inside the workspace files; leave it empty for all of them. The task starts once the folder has been quiet for 30 seconds, at most every 5 minutes.')
			}
			below
		>
			<div className="flex w-full gap-2">
				<Input
					value={trigger.folder}
					maxLength={500}
					onChange={(event) => onChange({ kind: 'files', folder: event.target.value })}
					placeholder="inbox"
					aria-label={t('bots.triggerFolder', 'Folder')}
					className="min-w-0 flex-1 focus-visible:outline-none!"
				/>
				<Button type="button" variant="outline" size="icon" aria-label={t('bots.chooseFolder', 'Choose a folder')} title={t('bots.chooseFolder', 'Choose a folder')} onClick={pick}>
					<FolderOpen />
				</Button>
			</div>
		</BotRow>
	);
}
