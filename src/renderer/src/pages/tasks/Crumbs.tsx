import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Item, ItemTitle } from '@/components/ui/item';
import { cn } from '@/lib/utils';

// The navigation bar title of the tasks page: "Background tasks", then the open task or form.
export function TaskCrumbs({ name, onBack }: { readonly name?: string; readonly onBack?: () => void }): ReactElement {
	const { t } = useTranslation();
	return (
		<>
			<Item
				as={onBack ? 'button' : 'div'}
				type={onBack ? 'button' : undefined}
				variant="ghost"
				className={cn('w-auto shrink-0 rounded-md p-0 text-muted-foreground', onBack && 'hover:text-foreground')}
				onClick={onBack}
			>
				<ItemTitle className="text-sm text-inherit">{t('navigationBar.backgroundTasks')}</ItemTitle>
			</Item>
			{name && (
				<>
					<span aria-hidden="true" className="text-muted-foreground/50">
						/
					</span>
					<Item variant="ghost" className="w-auto min-w-0 flex-nowrap p-0">
						<ItemTitle className="block min-w-0 shrink truncate text-sm">{name}</ItemTitle>
					</Item>
				</>
			)}
		</>
	);
}
