const mockCreate = jest.fn();
jest.mock('electron', () => ({
	...jest.requireActual('../../../../mocks/electron'),
	nativeImage: { createFromBuffer: (data: Buffer) => mockCreate(data) },
}));

import { mcpOutputImages } from '../../../../../src/main/agent/tools/mcp/images';
import { MCP_MAX_IMAGE_BYTES, MCP_MAX_IMAGE_EDGE, MCP_MAX_IMAGES } from '../../../../../src/main/agent/tools/mcp/limits';

const image = (width: number, height: number, png = 'png') => ({
	isEmpty: () => width === 0,
	getSize: () => ({ width, height }),
	resize: jest.fn((size: { width?: number; height?: number }) => image(size.width ?? 1, size.height ?? 1, `small ${JSON.stringify(size)}`)),
	toPNG: () => Buffer.from(png),
	toJPEG: () => Buffer.from('jpeg'),
});
const block = (mimeType = 'image/png') => ({ type: 'image', data: 'AAAA', mimeType });
const encoded = (text: string): string => Buffer.from(text).toString('base64');

it('hands on images only, encoded again, and at most three', () => {
	mockCreate.mockImplementation(() => image(10, 10));
	const content = [{ type: 'text', text: 'hi' }, null, { type: 'image' }, ...Array.from({ length: MCP_MAX_IMAGES + 2 }, () => block())];
	expect(mcpOutputImages({ content } as never)).toEqual(
		Array.from({ length: MCP_MAX_IMAGES }, () => ({ base64: encoded('png'), mimeType: 'image/png' }))
	);
	expect(mcpOutputImages({} as never)).toEqual([]);
});

it('leaves out an image that cannot be read', () => {
	mockCreate.mockImplementationOnce(() => image(0, 0)).mockImplementationOnce(() => image(10, 10));
	expect(mcpOutputImages({ content: [block(), block()] } as never)).toHaveLength(1);
});

it('makes the long side of a large image fit and sends a heavy one as JPEG', () => {
	mockCreate.mockImplementationOnce(() => image(MCP_MAX_IMAGE_EDGE + 1, 10)).mockImplementationOnce(() => image(10, MCP_MAX_IMAGE_EDGE + 1)).mockImplementationOnce(() => image(10, 10, 'x'.repeat(MCP_MAX_IMAGE_BYTES)));
	expect(mcpOutputImages({ content: [block(), block(), block()] } as never)).toEqual([
		{ base64: encoded(`small {"width":${MCP_MAX_IMAGE_EDGE}}`), mimeType: 'image/png' },
		{ base64: encoded(`small {"height":${MCP_MAX_IMAGE_EDGE}}`), mimeType: 'image/png' },
		{ base64: encoded('jpeg'), mimeType: 'image/jpeg' },
	]);
});
