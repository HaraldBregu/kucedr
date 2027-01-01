import { useTranslation } from 'react-i18next';
import { label } from './label';
import type { Last } from './Row';
import { useShown } from './useShown';

// The name of a terminal in the list: the one the user gave it, else what runs in it, else what it was last called.
export function useName(id: string, title?: string, last?: Last): string {
	const { t } = useTranslation();
	const live = useShown(id);
	return title ?? (live && label(live)) ?? last?.name ?? t('terminal.title', 'Terminal');
}
