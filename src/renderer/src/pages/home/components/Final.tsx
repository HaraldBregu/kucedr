import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingActivitySession } from '@shared/coding_types';
import { Markdown } from '@/components/prompt-kit/markdown';
import { markdownComponents } from './markdown';

export function Final({ session }: { readonly session: CodingActivitySession }): React.JSX.Element {
	const { t } = useTranslation();
	const [text, setText] = useState<string | null>(null);
	useEffect(() => {
		let active = true;
		void window.coder
			.activityLog(session.id)
			.then((snapshot) => {
				const last = snapshot.blocks.findLast((block) => block.type === 'message' && block.role !== 'user');
				if (active) setText(last?.type === 'message' ? last.content : '');
			})
			.catch(() => {
				if (active) setText('');
			});
		return () => {
			active = false;
		};
	}, [session.id, session.status, session.lastEvent]);
	if (!text) return <p className="text-xs text-muted-foreground">{t(text === null ? 'chat.coding.loading' : 'chat.coding.empty')}</p>;
	return (
		<Markdown className="min-w-0 max-w-full break-words text-xs [overflow-wrap:anywhere]" components={markdownComponents}>
			{text}
		</Markdown>
	);
}
