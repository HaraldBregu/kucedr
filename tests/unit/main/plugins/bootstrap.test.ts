import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const bootstrap = path.resolve('resources/plugins/bootstrap');
const skill = (name: string): string => path.join(bootstrap, 'skills', 'kucedr', 'scripts', `${name}.mjs`);
let folder: string;

const run = (command: string, args: string[], options: { cwd?: string; input?: string } = {}): string => {
	const { status, stdout, stderr } = spawnSync(command, args, {
		cwd: folder,
		encoding: 'utf8',
		env: {
			...process.env,
			GIT_CONFIG_GLOBAL: path.join(folder, 'no-config'),
			GIT_CONFIG_NOSYSTEM: '1',
			GIT_AUTHOR_NAME: 'Test',
			GIT_AUTHOR_EMAIL: 'test@example.com',
			GIT_COMMITTER_NAME: 'Test',
			GIT_COMMITTER_EMAIL: 'test@example.com',
		},
		...options,
	});
	if (status !== 0) throw new Error(`${command} ${args.join(' ')}: ${stderr}`);
	return stdout;
};
const node = (script: string, ...args: string[]): string => run(process.execPath, [script, ...args]);
const write = (file: string, content: string | Buffer): void => {
	mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
	writeFileSync(path.join(folder, file), content);
};
const read = (file: string): string => readFileSync(path.join(folder, file), 'utf8');
const commit = (repository: string, message: string): void => {
	run('git', ['add', '--all'], { cwd: path.join(folder, repository) });
	run('git', ['commit', '--quiet', '-m', message], { cwd: path.join(folder, repository) });
};

beforeEach(() => {
	folder = mkdtempSync(path.join(tmpdir(), 'kucedr-bootstrap-'));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe('logs', () => {
	it.each(['pre-tool-log', 'post-tool-log', 'pre-model-log', 'post-model-log'])('%s keeps every letter of a long text', (name) => {
		const text = '€'.repeat(200_000);
		const logs = path.join(folder, 'logs');
		run(process.execPath, [path.join(bootstrap, 'scripts', name, 'index.mjs')], {
			input: JSON.stringify({ event: 'EVENT', text, settings: { enabled: 'true', directory: logs } }),
		});

		const [file, ...others] = readdirSync(logs);
		expect(others).toEqual([]);
		expect(JSON.parse(readFileSync(path.join(logs, file), 'utf8')).text === text).toBe(true);
	});
});

describe('benchmark', () => {
	it('saves a diff that git can apply again byte for byte', () => {
		mkdirSync(path.join(folder, 'fixture'));
		run('git', ['init', '--quiet'], { cwd: path.join(folder, 'fixture') });
		write('fixture/notes.txt', 'one\n\n\n\n');
		write('fixture/latin.txt', Buffer.from('caf\xe9\n', 'latin1'));
		commit('fixture', 'Start');
		const command = `printf 'two\\n\\n\\n\\n' > notes.txt && printf 'th\\351\\n' > latin.txt`;

		node(skill('benchmark'), '--task', 'A1', '--contender', 'CX', '--fixture', 'fixture', '--dir', 'bench', '--run', '--', command);

		run('git', ['apply', path.join(folder, 'bench', 'results', 'raw', 'A1__CX__r1.diff')], { cwd: path.join(folder, 'fixture') });
		expect(read('fixture/notes.txt')).toBe('two\n\n\n\n');
		expect(readFileSync(path.join(folder, 'fixture', 'latin.txt'), 'latin1')).toBe('th\xe9\n');
	});
});

describe('consistency', () => {
	const stale = (text: string): string[] => {
		write('package.json', JSON.stringify({ scripts: { lint: 'eslint', 'test:unit': 'jest' } }));
		write('README.md', text);
		return JSON.parse(node(skill('consistency'), '.', '--json')).stale.map(({ claim }: { claim: string }) => claim);
	};

	it('finds a script that is there also at the end of a sentence and after flags', () => {
		expect(stale('First npm run lint. Then npm run test:unit, or npm run --silent lint and npm run -s --if-present test:unit.\n')).toEqual([]);
	});

	it('names a script that is missing, without the full stop or the flag', () => {
		expect(stale('Do npm run build.\nAnd npm run --silent start:dev.\n')).toEqual(['npm run build', 'npm run start:dev']);
	});

	it('leaves out the scripts of another folder', () => {
		expect(stale('Do npm run --prefix web build.\nOr npm run -C web build.\n')).toEqual([]);
	});
});

describe('changelog', () => {
	it.each([
		['with brackets', '## [Unreleased]\n\n- Soon.\n\n', '## [1.2.0] - 2026-01-02\n\n- Old.\n'],
		['without brackets', '## Unreleased\n\n- Soon.\n\n', '## 1.2.0 (2026-01-02)\n\n- Old.\n\n## 1.1.0\n\n- Older.\n'],
		['with a v', '## How to read this\n\nNewest first.\n\n', '## v1.2.0\n\n- Old.\n'],
	])('puts a new release above the latest one of headings %s', (_name, before, after) => {
		run('git', ['init', '--quiet']);
		write('CHANGELOG.md', `# Changelog\n\n${before}${after}`);
		commit('.', 'Add a button');

		node(skill('changelog'), '.', '--version', '1.3.0', '--write');

		const text = read('CHANGELOG.md');
		const start = `# Changelog\n\n${before}`;
		expect(text.startsWith(`${start}## [1.3.0] - `)).toBe(true);
		expect(text).toContain('- Add a button (');
		expect(text.endsWith(`\n${after}`)).toBe(true);
	});
});

describe('planning', () => {
	const move = (...lines: string[]): string => {
		write('todo.md', `${lines.join('\n')}\n`);
		node(skill('planning'), '.', '--write');
		return read('todo.md');
	};

	it('moves a finished item in one piece with the notes between its sub-items', () => {
		const first = ['- [ ] **F-001** Search. `in progress`', '  - [x] Index.', '', '  A note.', '', '  1. [x] Page.'];
		const text = move('# To do', '', ...first, '- [ ] **F-002** Export. `open`');

		expect(text).toBe(['# To do', '', '- [ ] **F-002** Export. `open`', '', '## Done', '', '- [x] **F-001** Search. `done`', ...first.slice(1), ''].join('\n'));
	});

	it('leaves an item open while a sub-item after a note is open', () => {
		const lines = ['- [ ] **F-001** Search. `open`', '  - [x] Index.', '', '  A note.', '', '  - [ ] Page.'];

		expect(move(...lines)).toBe(`${lines.join('\n')}\n`);
	});

	it('keeps code at the end of the text of a finished item and puts the status after it', () => {
		expect(move('- [x] **F-001** Rename to `search.ts`', '- [x] **F-002** Remove `old.ts` `blocked`')).toBe(
			['', '', '## Done', '', '- [x] **F-001** Rename to `search.ts` `done`', '- [x] **F-002** Remove `old.ts` `done`', ''].join('\n')
		);
	});
});

const app = (name: string, stubs: Record<string, unknown>): JSDOM['window'] => {
	const html = readFileSync(path.join(bootstrap, 'apps', name, 'index.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
	const { window } = new JSDOM(html, { url: 'https://app.test/', runScripts: 'outside-only' });
	Object.assign(window, stubs);
	return window;
};
const start = (window: JSDOM['window'], name: string): void => {
	window.eval(readFileSync(path.join(bootstrap, 'apps', name, 'app.js'), 'utf8'));
};

describe('Paint', () => {
	const name = 'kids/games/paint';
	const open = () => {
		const saved: string[] = [];
		const window = app(name, {
			sfx: jest.fn(),
			app: {
				readAppStoreFile: async () => {
					throw new Error('No picture yet.');
				},
				writeAppStoreFile: async (_file: string, data: Uint8Array) => void saved.push(Buffer.from(data).toString()),
			},
		});
		const canvas = window.document.getElementById('canvas') as HTMLCanvasElement;
		const drawn: string[] = [];
		Object.assign(canvas, {
			getContext: () => new Proxy({}, { get: (_target, key) => (key === 'lineTo' ? () => drawn.push('line') : () => undefined), set: () => true }),
			setPointerCapture: () => undefined,
			toDataURL: () => `data:image/png;base64,${Buffer.from(`${drawn.length} lines`).toString('base64')}`,
		});
		start(window, name);
		const at = (clientX: number) => new window.MouseEvent('pointerdown', { clientX }) as PointerEvent;
		return { canvas, saved, at, leave: () => window.dispatchEvent(new window.Event('beforeunload')), close: () => window.close() };
	};

	it('saves the last stroke when the page is left right after it', () => {
		const { canvas, saved, at, leave, close } = open();
		canvas.onpointerdown!(at(1));
		canvas.onpointermove!(at(2));
		canvas.onpointerup!(at(2));

		leave();

		expect(saved).toEqual(['2 lines']);
		close();
	});

	it('saves a stroke still under the finger when the page is left', () => {
		const { canvas, saved, at, leave, close } = open();
		canvas.onpointerdown!(at(1));

		leave();

		expect(saved).toEqual(['1 lines']);
		close();
	});

	it('saves nothing when nothing was drawn', () => {
		const { saved, leave, close } = open();

		leave();

		expect(saved).toEqual([]);
		close();
	});
});

describe('Notes', () => {
	it('closes the name field and says why when a rename fails', async () => {
		const chain: unknown = new Proxy(() => undefined, { get: () => chain, apply: () => chain });
		const window = app('notes', {
			createNoteEditor: () => ({ setEditable: jest.fn(), getMarkdown: () => '', chain: () => chain, commands: { focus: jest.fn() }, on: jest.fn(), isActive: () => false }),
			store: { get: async (key: string) => ({ folder: 'Notes', note: 'Notes/one.md' })[key], set: jest.fn() },
			agent: {
				listWorkspaceFiles: async () => [
					{ type: 'directory', name: 'Notes', path: 'Notes', children: [{ type: 'file', name: 'one.md', path: 'Notes/one.md' }] },
				],
				readWorkspaceFile: async () => 'Text',
				renameWorkspaceEntry: async () => {
					throw new Error('There is a note of this name.');
				},
				onWorkspaceChanged: jest.fn(),
			},
		});
		const { document } = window;
		const settled = async (done: () => boolean): Promise<void> => {
			for (let turn = 0; turn < 100 && !done(); turn += 1) await new Promise((resolve) => setImmediate(resolve));
		};
		start(window, 'notes');
		await settled(() => document.querySelector('#list [aria-selected="true"]') !== null);
		document.querySelector('#list li')!.dispatchEvent(new window.MouseEvent('dblclick'));
		const input = document.querySelector<HTMLInputElement>('#list input')!;
		input.value = 'two';

		input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter' }));
		await settled(() => document.getElementById('status')!.textContent !== '');

		expect(document.getElementById('status')!.textContent).toBe('There is a note of this name.');
		expect(document.querySelector('#list input')).toBeNull();
		expect(document.querySelector('#list strong')!.textContent).toBe('one');
		window.close();
	});
});
