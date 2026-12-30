import { workspaceFileType } from '@shared/workspace';
import { toBase64 } from '@shared/base64';

const IMAGE = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?((?:\s+"[^"]*")?)\s*\)/g;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;

export async function inlineImages(documentPath: string, markdown: string): Promise<string> {
	const base = new URL('http://workspace/');
	base.pathname = `/${documentPath.replaceAll('\\', '/').replaceAll('%', '%25')}`;
	const sources = new Map<string, string | null>();
	let total = 0;
	for (const match of markdown.matchAll(IMAGE)) {
		const src = match[2];
		if (sources.has(src) || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) continue;
		sources.set(src, null);
		try {
			const path = decodeURIComponent(new URL(src, base).pathname.slice(1));
			const { kind, mimeType } = workspaceFileType(path);
			if (kind !== 'image' || !mimeType) continue;
			const asset = await window.agent.readWorkspaceAsset(path);
			if (asset.data.length > MAX_IMAGE_BYTES || total + asset.data.length > MAX_TOTAL_BYTES) continue;
			total += asset.data.length;
			sources.set(src, `data:${asset.mimeType};base64,${toBase64(asset.data)}`);
		} catch {
			continue;
		}
	}
	return markdown.replace(IMAGE, (whole, alt: string, src: string, title: string) => {
		const inlined = sources.get(src);
		return inlined ? `![${alt}](${inlined}${title})` : whole;
	});
}
