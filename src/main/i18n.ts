import path from 'node:path';
import { readFileSync } from 'node:fs';
import { resourceRoot } from './shared/resource_root';

export type Translations = Record<string, string>;

const loaded = new Map<string, Translations>();

export function loadTranslations(lng: string, component: string): Translations {
	const filePath = path.join(resourceRoot(), `resources/i18n/${lng}/${component}.json`);
	const cached = loaded.get(filePath);
	if (cached) return cached;
	const translations = JSON.parse(readFileSync(filePath, 'utf-8')) as Translations;
	loaded.set(filePath, translations);
	return translations;
}
