import { workspaceFileType } from '@shared/workspace';

const IMAGE = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?((?:\s+"[^"]*")?)\s*\)/g;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;

function toBase64(bytes: Uint8Array): string {
	let binary = '';
	for (let index = 0; index < bytes.length; index += 0x8000)
		binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
	return btoa(binary);
}

export async function inlineImages(documentPath: string, markdown: string): Promise<string> {
	const base = new URL('http://workspace/');
	base.pathname = `/${documentPath.replaceAll('\\', '/')}`;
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
