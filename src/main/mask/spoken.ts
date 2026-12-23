import { loadTranslations } from '../i18n';
import { getLanguage } from '../settings_store';
import { session } from './session';

export function spoken(text: string): string {
	if (typeof text !== 'string') throw new Error('Speech synthesis text is required.');
	const names = (loadTranslations(getLanguage(), 'main') as unknown as { voice: { hidden: Record<string, string> } }).voice
		.hidden;
	return session()
		.hide(text)
		.replace(/\[([A-Z_]+)_(\d+)\]/g, (placeholder, kind: string, number: string) =>
			names[kind] ? names[kind].replace('{{number}}', number) : placeholder
		);
}
