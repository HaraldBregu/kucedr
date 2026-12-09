const invoke = jest.fn();
const on = jest.fn();
const removeListener = jest.fn();

jest.mock('electron', () => ({
	ipcRenderer: { invoke, on, removeListener },
}));

import { coding } from '../../../../src/preload/coding';

beforeEach(() => {
	jest.clearAllMocks();
	invoke.mockResolvedValue({
		success: true,
		data: { projectId: 'project-1', sessionId: 'session-1', output: 'reply' },
	});
});

it('validates settings before forwarding them to main', () => {
	expect(() =>
		coding.saveSettings({
			runtime: 'pi',
			providerId: '',
			modelId: 'model',
			thinkingLevel: 'medium',
			toolMode: 'read-only',
		} as never)
	).toThrow('Invalid coding settings.');
});
