import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

jest.mock('../../../../src/main/agent/tools/web/fetch_web_page', () => ({ fetchWebPageTool: { run: jest.fn() } }));

import { protectedRoots } from '../../../../src/main/agent/permissions/protected';
import { createSchedule, updateSchedule } from '../../../../src/main/tasks';
import { listeners } from '../../../../src/main/tasks/tasks_module_state';
import { pageDir } from '../../../../src/main/tasks/tasks_page_dir';
import { setTaskState } from '../../../../src/main/tasks/tasks_store';

const previous = process.env.KUCEDR_E2E_DATA_ROOT;
const trigger = { kind: 'page', url: 'https://example.com/', minutes: 10 } as const;
let base: string;

const watching = (): { id: string; copy: string } => {
	const { id } = createSchedule({ name: 'Watcher', prompt: 'Compare it', toolsAllow: [], trigger });
	const copy = path.join(pageDir(), `${id}.json`);
	fs.writeFileSync(copy, '{}');
	return { id, copy };
};

beforeEach(() => {
	base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-task-pages-')));
	process.env.KUCEDR_E2E_DATA_ROOT = base;
	for (const name of ['workspace', 'task-pages']) fs.mkdirSync(path.join(base, name));
	setTaskState({ schedules: [] });
	jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
	for (const stop of listeners.values()) stop();
	listeners.clear();
	jest.restoreAllMocks();
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	fs.rmSync(base, { recursive: true, force: true });
});

it('keeps the copy of a page as long as the task watches one', () => {
	const { id, copy } = watching();
	updateSchedule(id, { prompt: 'Compare it well' });
	expect(fs.existsSync(copy)).toBe(true);
	updateSchedule(id, { trigger: { kind: 'event' } });
	expect(fs.existsSync(copy)).toBe(false);
});

it('keeps the copies closed to agents', () => {
	expect(protectedRoots().read).toContain(path.join(base, 'task-pages'));
});
