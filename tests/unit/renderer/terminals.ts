import type { Live } from '../../../src/renderer/src/pages/home/terminal/live';
import type { TerminalCreateRequest, TerminalDataEvent, TerminalExitEvent, TerminalSessionInfo } from '../../../src/shared/terminal';

const drawn: Record<string, unknown> = { measureText: () => ({ width: 8 }), getImageData: () => ({ data: [0, 0, 0, 255] }) };
const context = new Proxy(drawn, { get: (known, name: string) => known[name] ?? (() => undefined), set: () => true });
HTMLCanvasElement.prototype.getContext = (() => context) as never;

export const mark = (data: string): string => `\x1b]133;${data}\x07`;
export const prompt = `${mark('A')}$ ${mark('B')}`;
export const begins = (command: string): string => `${prompt}${command}\r\n${mark('C')}`;

export const api = {
	create: jest.fn(),
	write: jest.fn(),
	resize: jest.fn(),
	kill: jest.fn(),
	detach: jest.fn(),
	focus: jest.fn(),
	locate: jest.fn(),
	reveal: jest.fn(),
};
export const notify = jest.fn();
export const writeText = jest.fn();
export const readText = jest.fn();

const data = new Set<(event: TerminalDataEvent) => void>();
const exit = new Set<(event: TerminalExitEvent) => void>();
const sized = new Set<(entries: []) => void>();
let size = 100;

export const settle = async (ms = 20): Promise<void> => {
	for (let turn = 0; turn < ms; turn += 1) await new Promise((done) => setTimeout(done, 1));
};
export const info = (request: TerminalCreateRequest, more: Partial<TerminalSessionInfo> = {}): TerminalSessionInfo => ({
	id: request.id,
	shell: '/bin/zsh',
	cwd: request.cwd ?? '/home',
	cols: request.cols,
	rows: request.rows,
	createdAt: Date.now(),
	host: 'my-mac',
	...more,
});
export const emits = (event: TerminalDataEvent): void => data.forEach((listener) => listener(event));
export const exits = (event: TerminalExitEvent): void => exit.forEach((listener) => listener(event));
export const resized = (next = size): void => {
	size = next;
	sized.forEach((listener) => listener([]));
};
export const prints = async (id: string, text: string): Promise<void> => {
	emits({ id, data: text });
	await settle();
};
export const sent = (): string => api.write.mock.calls.map(([{ data: text }]) => text).join('');
export const screen = ({ term }: Live): string =>
	Array.from({ length: term.buffer.active.length }, (_, at) => term.buffer.active.getLine(at)?.translateToString(true) ?? '')
		.join('\n')
		.trimEnd();

export function terminals(): void {
	size = 100;
	sized.clear();
	data.clear();
	exit.clear();
	for (const mock of [...Object.values(api), notify, writeText, readText]) mock.mockReset();
	api.create.mockImplementation(async (request: TerminalCreateRequest) => info(request));
	api.kill.mockResolvedValue(true);
	api.locate.mockResolvedValue([]);
	api.reveal.mockResolvedValue(undefined);
	notify.mockResolvedValue(undefined);
	writeText.mockResolvedValue(undefined);
	jest.spyOn(document, 'hasFocus').mockReturnValue(true);
	for (const side of ['clientWidth', 'clientHeight'] as const) jest.spyOn(HTMLElement.prototype, side, 'get').mockImplementation(() => size);
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Object.defineProperty(window, 'ResizeObserver', {
		configurable: true,
		value: class {
			constructor(readonly listener: (entries: []) => void) {}
			observe(): void {
				sized.add(this.listener);
			}
			unobserve(): void {
				sized.delete(this.listener);
			}
			disconnect(): void {
				sized.delete(this.listener);
			}
		},
	});
	Object.defineProperty(window, 'terminalAPI', {
		configurable: true,
		value: {
			...api,
			onData: (listener: (event: TerminalDataEvent) => void) => (data.add(listener), () => data.delete(listener)),
			onExit: (listener: (event: TerminalExitEvent) => void) => (exit.add(listener), () => exit.delete(listener)),
		},
	});
	Object.defineProperty(window, 'app', { configurable: true, value: { notify, getPathForFile: (file: File) => `/files/${file.name}` } });
	Object.defineProperty(window, 'models', { configurable: true, value: {} });
	Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText, readText } });
}
