import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

// The navigation bar title of the tasks page: "Background tasks", then the open task or form.
export function TaskCrumbs({ name, onBack }: { readonly name?: string; readonly onBack?: () => void }): ReactElement {
	const { t } = useTranslation();
	const root = t('navigationBar.backgroundTasks');
	return (
		<>
			{onBack ? (
				<button type="button" className="shrink-0 font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground" onClick={onBack}>
					{root}
				</button>
			) : (
				<span className="shrink-0 font-medium text-muted-foreground">{root}</span>
			)}
			{name && (
				<>
					<span aria-hidden="true" className="text-muted-foreground/50">
						/
					</span>
					<span className="truncate font-medium">{name}</span>
				</>
			)}
		</>
	);
}
