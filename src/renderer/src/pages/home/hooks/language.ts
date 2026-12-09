export const DICTATION_LANGUAGE_KEY = 'dictation-language';

export function dictationLanguage(): 'en' | 'it' | undefined {
	const stored = localStorage.getItem(DICTATION_LANGUAGE_KEY);
	return stored === 'en' || stored === 'it' ? stored : undefined;
}
