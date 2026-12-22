import { nativeImage } from 'electron';
import type { McpCallResult } from '../../../mcp';
import type { ImageOutput } from '../image_output';
import { MCP_MAX_IMAGE_BYTES, MCP_MAX_IMAGE_EDGE, MCP_MAX_IMAGES } from './limits';

/** The PNG and JPEG images of a tool result, encoded again: a broken or oversized one would fail every later request of the chat. */
export function mcpOutputImages(result: McpCallResult): ImageOutput['images'] {
	const blocks: unknown[] = Array.isArray(result.content) ? result.content : [];
	return blocks
		.map((block) => (block ?? {}) as Record<string, unknown>)
		.filter((block) => block.type === 'image' && typeof block.data === 'string')
		.slice(0, MCP_MAX_IMAGES)
		.flatMap(({ data, mimeType }) => {
			let image = nativeImage.createFromBuffer(Buffer.from(data as string, 'base64'));
			if (image.isEmpty()) return [];
			const { width, height } = image.getSize();
			if (Math.max(width, height) > MCP_MAX_IMAGE_EDGE)
				image = image.resize(width > height ? { width: MCP_MAX_IMAGE_EDGE } : { height: MCP_MAX_IMAGE_EDGE });
			const png = mimeType === 'image/png' ? image.toPNG().toString('base64') : '';
			return png && png.length <= MCP_MAX_IMAGE_BYTES
				? [{ base64: png, mimeType: 'image/png' }]
				: [{ base64: image.toJPEG(80).toString('base64'), mimeType: 'image/jpeg' }];
		});
}
