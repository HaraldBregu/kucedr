import { taskStart } from '../../../src/renderer/src/pages/tasks/start';

it.each([
	['a schedule', { cronExpression: '0 9 * * *' }, { kind: 'schedule', cron: '0 9 * * *' }],
	['a watched folder', { fileTrigger: { folder: 'inbox' } }, { kind: 'files', folder: 'inbox' }],
	['a web address that is called', { webhook: { id: 'secret' } }, { kind: 'webhook' }],
	['any other start', { trigger: { kind: 'page', url: 'https://example.com' } }, { kind: 'page', url: 'https://example.com' }],
	['no start', {}, undefined],
])('reads the start of a task saved with %s', (_name, task, start) => {
	expect(taskStart(task as unknown as Parameters<typeof taskStart>[0])).toEqual(start);
});
