import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import it from '../../../resources/i18n/it/main.json';
import { APP_LANGUAGES, APP_SETTING_DEFAULTS, type AppLanguage } from '../../shared/app_types';

export const LANGUAGE_STORAGE_KEY = 'app-language';

export function getInitialLanguage(): AppLanguage {
	try {
		const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
		if (APP_LANGUAGES.includes(stored as AppLanguage)) return stored as AppLanguage;
	} catch {
		// localStorage may be unavailable in some contexts
	}
	return APP_SETTING_DEFAULTS.language;
}

i18n.use(initReactI18next).init({
	resources: {
		en: { translation: en },
		it: { translation: it },
	},
	lng: getInitialLanguage(),
	fallbackLng: APP_SETTING_DEFAULTS.language,
	interpolation: {
		escapeValue: false,
	},
});

export default i18n;
