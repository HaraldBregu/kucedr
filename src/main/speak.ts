import type { AppLanguage } from '../shared/app_types';
import { loadTranslations } from './i18n';
import { spoken, type Phrases } from './phrase';

export function speak(language: AppLanguage): void {
	try {
		spoken.texts = (loadTranslations(language, 'main') as unknown as { mainProcess: Phrases }).mainProcess;
	} catch (error) {
		console.error('[i18n] Could not read the language file', error);
	}
}
