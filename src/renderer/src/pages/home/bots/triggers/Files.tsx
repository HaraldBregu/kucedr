import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { BotTrigger } from '@shared/bot';
import { Input } from '@/components/ui/input';
import { BotRow } from '../Row';

// A background task that starts when files change: the folder it watches.
export function FilesTrigger({
	trigger,
	onChange,
}: {
	readonly trigger: Extract<BotTrigger, { kind: 'files' }>;
	readonly onChange: (trigger: BotTrigger) => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<BotRow
			title={t('bots.triggerFolder', 'Folder')}
			hint={t('bots.triggerFilesHint', 'A folder inside the workspace files; leave it empty for all of them. The task starts once the folder has been quiet for 30 seconds, at most every 5 minutes.')}
			below
		>
			<Input
				value={trigger.folder}
				maxLength={500}
				onChange={(event) => onChange({ kind: 'files', folder: event.target.value })}
				placeholder="inbox"
				aria-label={t('bots.triggerFolder', 'Folder')}
				className="focus-visible:outline-none!"
			/>
		</BotRow>
	);
}
