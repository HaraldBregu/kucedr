import { setProvider } from '../../../../src/main/settings_store';
import { loadProviders } from '../../../../src/main/models';
import { resolveRuntime } from '../../../../src/main/tasks/tasks_resolve_runtime';
import type { TaskSchedule } from '../../../../src/main/tasks/tasks_types';

jest.mock('../../../../src/main/providers/restrict', () => ({ restrictProviderPermissions: jest.fn() }));
jest.mock('../../../../src/main/models', () => ({ ...jest.requireActual<object>('../../../../src/main/models'), loadProviders: jest.fn(() => []) }));

const task = (providerId: string, modelId = 'made-yesterday'): TaskSchedule => ({ model: { providerId, modelId } }) as TaskSchedule;

it('runs a task on a model of the provider the user added, which no plugin names', () => {
	expect(() => resolveRuntime(task('custom'))).toThrow('The model "made-yesterday" of "custom" is no longer available.');
	setProvider({ id: 'custom', name: 'Example', apiKey: 'key', baseUrl: 'https://models.example' }, 'models');
	expect(resolveRuntime(task('custom'))).toEqual({ providerId: 'custom', modelId: 'made-yesterday', options: {} });
});

it('runs a task on a model of a live list only while that provider is set up', () => {
	jest.mocked(loadProviders).mockReturnValue([{ id: 'live', name: 'Live', modelsUrl: 'https://live.example/models' }, { id: 'fixed', name: 'Fixed' }] as never);
	expect(() => resolveRuntime(task('live'))).toThrow('no longer available');
	for (const id of ['live', 'fixed']) setProvider({ id, name: id, apiKey: 'key', baseUrl: `https://${id}.example` }, 'models');
	expect(resolveRuntime(task('live'))).toMatchObject({ modelId: 'made-yesterday' });
	expect(() => resolveRuntime(task('fixed'))).toThrow('no longer available');
});
