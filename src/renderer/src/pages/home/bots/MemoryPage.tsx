import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Markdown } from '@/components/prompt-kit/markdown';
import { markdownComponents } from '../components/markdown';

// What one bot remembers, as its memory file reads.
export function BotMemoryPage({ id }: { readonly id: string }): ReactElement {
	const { t } = useTranslation();
	const [content, setContent] = useState<string>();
	const [error, setError] = useState('');
	useEffect(() => {
		void window.bots
			.memory(id)
			.then(setContent)
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	}, [id]);
	if (error)
		return (
			<p role="alert" className="text-sm text-destructive">
				{error}
			</p>
		);
	if (content === undefined) return <p className="text-sm text-muted-foreground">{t('common.loading', 'Loading…')}</p>;
	return content.trim() ? (
		<Markdown className="min-w-0 break-words text-sm [overflow-wrap:anywhere]" components={markdownComponents}>
			{content}
		</Markdown>
	) : (
		<p className="text-sm text-muted-foreground">{t('bots.memoryEmpty', 'Nothing remembered yet.')}</p>
	);
}
