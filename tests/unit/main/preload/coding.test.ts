const invoke = jest.fn();
const on = jest.fn();
const removeListener = jest.fn();

jest.mock('electron', () => ({
	ipcRenderer: { invoke, on, removeListener },
}));

import { coding } from '../../../../src/preload/coding';
import { CodingChannels } from '../../../../src/shared/ipc_channels_definitions';

beforeEach(() => {
	jest.clearAllMocks();
	invoke.mockResolvedValue({
		success: true,
		data: { projectId: 'project-1', sessionId: 'session-1', output: 'reply' },
	});
});

it('normalizes project identifiers before forwarding them', async () => {
	await coding.openProject(' project-1 ');
	expect(invoke).toHaveBeenCalledWith(CodingChannels.openProject, 'project-1');

	await coding.getProjectInstructions(' project-1 ');
	expect(invoke).toHaveBeenCalledWith(CodingChannels.getProjectInstructions, 'project-1');

	const update = { content: '  keep whitespace\n', expectedRevision: 'revision-1' };
	await coding.saveProjectInstructions(' project-1 ', update);
	expect(invoke).toHaveBeenCalledWith(CodingChannels.saveProjectInstructions, 'project-1', update);

	expect(() => coding.removeProject(' ')).toThrow('Invalid coding project id.');
	expect(() =>
		coding.saveProjectInstructions('project-1', { content: 'content', expectedRevision: '' })
	).toThrow('Invalid coding project instructions.');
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

it('forwards valid Coder layout and rejects invalid widths', async () => {
	const layout = {
		sidebarOpen: true,
		viewerOpen: false,
		sidebarWidth: 280,
		viewerWidth: 420,
	};
	await coding.getLayout();
	expect(invoke).toHaveBeenCalledWith(CodingChannels.getLayout);
	await coding.saveLayout(layout);
	expect(invoke).toHaveBeenCalledWith(CodingChannels.saveLayout, layout);
	expect(() => coding.saveLayout({ ...layout, sidebarWidth: Number.NaN })).toThrow(
		'Invalid Coder layout.'
	);
});


it('forwards named workspace creation and rejects invalid configuration before IPC', async () => {
	const input = { name: 'Workspace name' };
	await coding.addProject(input);
	expect(invoke).toHaveBeenCalledWith(CodingChannels.addProject, input);
	invoke.mockClear();
	expect(() => coding.addProject({ name: ' ' })).toThrow('Invalid Coder workspace configuration');
	expect(invoke).not.toHaveBeenCalled();
});


it('validates and forwards workspace settings updates', async () => {
	const input = { name: 'Workspace' };
	await coding.updateProject(' project-1 ', input);
	expect(invoke).toHaveBeenCalledWith(CodingChannels.updateProject, 'project-1', input);
	expect(() => coding.updateProject('', input)).toThrow('Invalid Coder workspace');
	expect(() => coding.updateProject('project-1', { name: ' ' })).toThrow('Invalid Coder workspace');
});
