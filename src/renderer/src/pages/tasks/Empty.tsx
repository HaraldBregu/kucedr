import type { ReactElement } from 'react';
import { ListChecks } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';

export function TasksEmpty(): ReactElement {
	const { t } = useTranslation();
	return (
		<Empty className="min-h-0 flex-1">
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<ListChecks />
				</EmptyMedia>
				<EmptyTitle>{t('navigationBar.backgroundTasksPick')}</EmptyTitle>
				<EmptyDescription>{t('navigationBar.backgroundTasksDescription')}</EmptyDescription>
			</EmptyHeader>
		</Empty>
	);
}
