import { useState, type ReactElement } from 'react';
import { Brain, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Markdown } from '@/components/prompt-kit/markdown';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { markdownComponents } from '../components/markdown';
import { BotRow } from './Row';

// What one bot remembers: a row that opens its memory file, and shows it in its folder from its menu.
export function BotMemory({ id }: { readonly id: string }): ReactElement {
	const { t } = useTranslation();
	const [content, setContent] = useState<string>();
	const [error, setError] = useState('');
	const fail = (reason: unknown): void => setError(reason instanceof Error ? reason.message : String(reason));
	return (
		<>
			<div className="overflow-hidden rounded-xl bg-muted/50">
				<BotRow
					icon={Brain}
					title={<span title={t('bots.memoryHint', 'What the bot remembers from its own chats and tasks, kept apart from your main memory.')}>{t('bots.memory', 'Memory')}</span>}
					onClick={() => {
						setError('');
						void window.bots.memory(id).then(setContent).catch(fail);
					}}
					onContextMenu={(event) => {
						event.preventDefault();
						setError('');
						void window.win
							.showContextMenu([{ id: 'open-location', label: t('navigationBar.openLocation', 'Open location') }])
							.then((action) => {
								if (action === 'open-location') void window.bots.openMemory(id).catch(fail);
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
			<Dialog open={content !== undefined} onOpenChange={(open) => !open && setContent(undefined)}>
				<DialogContent className="flex max-h-[80vh] flex-col sm:max-w-2xl">
					<DialogHeader>
						<DialogTitle>{t('bots.memory', 'Memory')}</DialogTitle>
					</DialogHeader>
					<div className="min-h-0 overflow-y-auto text-sm">
						{content?.trim() ? (
							<Markdown className="min-w-0 break-words [overflow-wrap:anywhere]" components={markdownComponents}>
								{content}
							</Markdown>
						) : (
							<p className="text-muted-foreground">{t('bots.memoryEmpty', 'Nothing remembered yet.')}</p>
						)}
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
}
