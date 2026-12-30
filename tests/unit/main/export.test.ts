import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const mockSave = jest.fn();
const mockWindow = jest.fn();
const mockFetch = jest.fn();
jest.mock('electron', () => ({
	...jest.requireActual('../../mocks/electron'),
	dialog: { showSaveDialog: (...args: unknown[]) => mockSave(...args) },
	BrowserWindow: function (options: unknown) {
		return mockWindow(options);
	},
	net: { fetch: (url: string) => mockFetch(url) },
}));

import { exportDocument } from '../../../src/main/export';
import { LOCAL_RESOURCE_SCHEME } from '../../../src/shared/schemes';

const directory = mkdtempSync(path.join(tmpdir(), 'kucedr-export-'));
const createWindow = (printToPDF = async () => Buffer.from('%PDF')) => {
	const handlers = new Map<string, (request: { url: string }) => Response>();
	let block: (details: { url: string }, callback: (answer: { cancel: boolean }) => void) => void = () => undefined;
	const window = {
		loaded: '',
		loadURL: jest.fn(async (url: string) => {
			window.loaded = await handlers.get('export')!({ url }).text();
		}),
		destroy: jest.fn(),
		webContents: {
			on: jest.fn(),
			printToPDF,
			session: {
				webRequest: { onBeforeRequest: (handler: typeof block) => void (block = handler) },
				protocol: {
					handle: (scheme: string, handler: (request: { url: string }) => Response) => handlers.set(scheme, handler),
					unhandle: (scheme: string) => handlers.delete(scheme),
				},
			},
		},
	};
	mockWindow.mockReturnValue(window);
	return {
		window,
		handlers,
		blocked: (url: string): boolean => {
			let cancel = false;
			block({ url }, (answer) => void (cancel = answer.cancel));
			return cancel;
		},
	};
};

beforeEach(() => mockSave.mockImplementation(async ({ defaultPath }) => ({ canceled: false, filePath: path.join(directory, defaultPath) })));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

it.each(['md', 'html', 'csv'] as const)('writes a document as %s where the user chose', async (format) => {
	await expect(exportDocument('Notes', format, 'content – ü')).resolves.toBe(true);

	expect(readFileSync(path.join(directory, `Notes.${format}`), 'utf8')).toBe('content – ü');
	expect(mockWindow).not.toHaveBeenCalled();
});

it('writes nothing when the user cancels', async () => {
	mockSave.mockResolvedValue({ canceled: true });

	await expect(exportDocument('Cancelled', 'pdf', '<p>x</p>')).resolves.toBe(false);

	expect(mockWindow).not.toHaveBeenCalled();
	expect(readdirSync(directory).some((name) => name.startsWith('Cancelled'))).toBe(false);
});

it('prints a page that runs no scripts and loads nothing from the web', async () => {
	const { window, blocked, handlers } = createWindow();

	await expect(exportDocument('Page', 'pdf', '<p>Hello</p>')).resolves.toBe(true);

	expect(readFileSync(path.join(directory, 'Page.pdf'), 'utf8')).toBe('%PDF');
	expect(window.loaded).toBe('<p>Hello</p>');
	expect(mockWindow.mock.calls[0][0]).toMatchObject({ show: false, webPreferences: { javascript: false } });
	expect(['https://tracker.example/pixel.png', 'http://127.0.0.1/', 'file:///etc/passwd', 'export://document/other'].map(blocked)).toEqual([true, true, true, true]);
	expect(['export://document/', 'data:image/png;base64,AA==', `${LOCAL_RESOURCE_SCHEME}://picture.png`].map(blocked)).toEqual([false, false, false]);
	expect(window.destroy).toHaveBeenCalled();
	expect([...handlers.keys()]).toEqual([]);
});

it('closes the hidden page when it cannot be printed and leaves no file', async () => {
	const { window } = createWindow(async () => {
		throw new Error('Printing failed');
	});

	await expect(exportDocument('Broken', 'pdf', '<p>x</p>')).rejects.toThrow('Printing failed');

	expect(window.destroy).toHaveBeenCalled();
	expect(readdirSync(directory)).not.toContain('Broken.pdf');
});
