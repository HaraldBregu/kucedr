import { mainProcess as english } from '../../resources/i18n/en/main.json';

export type PhraseKey = keyof typeof english;
export type Phrases = Record<PhraseKey, string>;

export const spoken: { texts: Phrases } = { texts: english };

export function phrase(key: PhraseKey, values: Record<string, unknown> = {}): string {
	return spoken.texts[key].replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(values[name]));
}
