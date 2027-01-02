import { loadTranslations } from '../../../../i18n';
import { getLanguage } from '../../../../settings_store';

export function words(): Record<string, string> {
	return (loadTranslations(getLanguage(), 'main') as unknown as { browserPane: Record<string, string> }).browserPane;
}
