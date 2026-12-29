import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleAlert } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';

export function BrowserFailed({
	error,
	onRetry,
}: {
	readonly error: string;
	readonly onRetry?: () => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<Empty role="alert">
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<CircleAlert />
				</EmptyMedia>
				<EmptyTitle>{t('browserPane.failed')}</EmptyTitle>
				<EmptyDescription>{error}</EmptyDescription>
			</EmptyHeader>
			{onRetry ? (
				<EmptyContent>
					<Button type="button" variant="outline" onClick={onRetry}>
						{t('browserPane.retry')}
					</Button>
				</EmptyContent>
			) : null}
		</Empty>
	);
}
