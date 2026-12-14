import { useState, type ReactElement } from 'react';
import { Brain, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BotRow } from './Row';

// The row that opens what one bot remembers, and shows its memory file in its folder from its menu.
export function BotMemory({ id, onOpen }: { readonly id: string; readonly onOpen: () => void }): ReactElement {
	const { t } = useTranslation();
	const [error, setError] = useState('');
	return (
		<>
			<div className="overflow-hidden rounded-xl bg-muted/50">
				<BotRow
					icon={Brain}
					title={<span title={t('bots.memoryHint', 'What the bot remembers from its own chats and tasks, kept apart from your main memory.')}>{t('bots.memory', 'Memory')}</span>}
					onClick={onOpen}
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
				>
					<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
				</BotRow>
			</div>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
		</>
	);
}
