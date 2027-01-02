import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';

export function Failed({ onRetry }: { readonly onRetry: () => void }): ReactElement {
	const { t } = useTranslation();
	return (
		<Empty role="alert" className="flex-none border-0 p-0">
			<EmptyHeader>
				<EmptyTitle>{t('chat.loadFailed.title', 'Could not load this chat')}</EmptyTitle>
				<EmptyDescription>{t('chat.loadFailed.description', 'Its messages could not be read. Try again, or start a new chat.')}</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<Button type="button" variant="outline" size="sm" onClick={onRetry}>
					{t('browserPane.retry', 'Try again')}
				</Button>
			</EmptyContent>
		</Empty>
	);
}
