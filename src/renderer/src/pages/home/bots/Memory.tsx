import { useState, type ReactElement } from 'react';
import { Brain, FolderOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { BotRow } from './Row';

// What one bot remembers: a row whose button shows its memory file in its folder.
export function BotMemory({ id }: { readonly id: string }): ReactElement {
	const { t } = useTranslation();
	const [error, setError] = useState('');
	const open = (): void => {
		setError('');
		void window.bots.openMemory(id).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};
	return (
		<>
			<div className="overflow-hidden rounded-xl bg-muted/50">
				<BotRow
					icon={Brain}
					title={<span title={t('bots.memoryHint', 'What the bot remembers from its own chats and tasks, kept apart from your main memory.')}>{t('bots.memory', 'Memory')}</span>}
					onContextMenu={(event) => {
						event.preventDefault();
						void window.win
							.showContextMenu([{ id: 'open-location', label: t('navigationBar.openLocation', 'Open location') }])
							.then((action) => action === 'open-location' && open());
					}}
				>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label={t('navigationBar.openLocation', 'Open location')}
						title={t('navigationBar.openLocation', 'Open location')}
						onClick={open}
						className="text-muted-foreground"
					>
						<FolderOpen />
					</Button>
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
