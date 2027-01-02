import type { UrlMetadata } from '../shared/app_types';
import { decodeEntities } from './agent/knowledge/extract/entities';
import { metaContent } from './meta';
import { tags } from './tags';

export function metadata(html: string, pageUrl: URL): UrlMetadata {
	const meta = tags(html, 'meta');
	const title =
		metaContent(meta, 'og:title') ||
		metaContent(meta, 'twitter:title') ||
		html.match(/<title[^<>]*>([^<]*)<\/title>/i)?.[1]?.trim() ||
		pageUrl.hostname;
	const description =
		metaContent(meta, 'og:description') ||
		metaContent(meta, 'twitter:description') ||
		metaContent(meta, 'description');
	const imageValue = metaContent(meta, 'og:image') || metaContent(meta, 'twitter:image');
	const faviconValue =
		tags(html, 'link')
			.find((tag) => tag.get('rel')?.toLowerCase().includes('icon') && tag.get('href'))
			?.get('href') || '/favicon.ico';
	return {
		title: decodeEntities(title),
		description: decodeEntities(description),
		image: imageValue && URL.canParse(imageValue, pageUrl) ? new URL(imageValue, pageUrl).toString() : '',
		favicon: URL.canParse(faviconValue, pageUrl) ? new URL(faviconValue, pageUrl).toString() : '',
	};
}
