import { useState, type ReactElement } from 'react';
import { FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BotRow } from './Row';
import { BotSection } from './Section';

// The file that holds what one bot remembers; its menu shows it in its folder.
export function BotMemory({ id }: { readonly id: string }): ReactElement {
	const { t } = useTranslation();
	const [error, setError] = useState('');
	return (
		<>
			<BotSection title={t('bots.memory', 'Memory')}>
				<BotRow
					icon={FileText}
					onContextMenu={(event) => {
						event.preventDefault();
						setError('');
						void window.win
							.showContextMenu([{ id: 'open-location', label: t('navigationBar.openLocation', 'Open location') }])
							.then((action) => {
								if (action === 'open-location')
									void window.bots.openMemory(id).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
							});
					}}
					title={<span title={t('bots.memoryHint', 'What the bot remembers from its own chats and tasks, kept apart from your main memory.')}>MEMORY.md</span>}
				/>
			</BotSection>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
		</>
	);
}
