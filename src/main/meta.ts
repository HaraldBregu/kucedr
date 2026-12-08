import { tags } from './tags';

export function metaContent(html: string, key: string): string {
	for (const tag of tags(html, 'meta')) {
		const names = [tag.get('property'), tag.get('name')].map((value) => value?.toLowerCase());
		const content = tag.get('content')?.trim();
		if (content && names.includes(key.toLowerCase())) return content;
	}
	return '';
}
