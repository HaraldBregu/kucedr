import { markdownToPlainText } from '../../shared/plain';
import { loadTranslations } from '../i18n';
import { getLanguage } from '../settings_store';
import { session } from './session';

export function spoken(markdown: string, plain = false): string {
	if (typeof markdown !== 'string') throw new Error('Speech synthesis text is required.');
	const names = (loadTranslations(getLanguage(), 'main') as unknown as { voice: { hidden: Record<string, string> } }).voice
		.hidden;
	const { hide } = session();
	const name = (text: string): string =>
		text.replace(/[[\uE000]([A-Z_]+)_(\d+)[\]\uE001]/g, (placeholder, kind: string, number: string) =>
			names[kind] ? names[kind].replace('{{number}}', number) : placeholder
		);
	if (plain) return name(hide(markdown));
	const held = hide(markdown).replace(/\[([A-Z_]+)(_\d+)\]/g, (placeholder, kind: string, number: string) =>
		names[kind] ? `\uE000${kind}${number}\uE001` : placeholder
	);
	return name(hide(name(markdownToPlainText(held))));
}
