import { attachmentLimitError } from '../../../../src/shared/attachment_limit';

const MB = 1024 * 1024;
const image = { kind: 'image', extensions: ['.png', '.jpg'], maxBytes: 5 * MB, maxFiles: 2 };
const document = { kind: 'document', extensions: ['.pdf'], maxTotalBytes: 1.5 * MB };
const say = (key: string, values: Record<string, unknown> = {}): string => [key, ...Object.values(values)].join(' ');
const check = (...files: [string, number][]) => attachmentLimitError(files.map(([name, size]) => ({ name, size })), [image, document] as never, say as never);

it('accepts files up to the limits of the model', () => {
	expect(check(['a.png', 5 * MB], ['b.PNG', 1], ['c.pdf', 1.5 * MB])).toBeUndefined();
	expect(check(['notes.txt', 900 * MB])).toBeUndefined();
});

it('names the file that is too large, whatever case its name has', () => {
	expect(check(['small.png', 1], ['Large.JPG', 5 * MB + 1])).toBe('attachmentOverLimit Large.JPG 5 MB attachmentKind_image');
});

it('counts files and adds up sizes for each kind alone', () => {
	expect(check(['a.png', 1], ['b.jpg', 1], ['c.png', 1])).toBe('attachmentTooMany 2 attachmentKind_image');
	expect(check(['a.pdf', MB], ['b.pdf', MB])).toBe('attachmentsOverLimit 1.5 MB attachmentKind_document');
	expect(check(['a.pdf', MB], ['b.png', MB])).toBeUndefined();
});
