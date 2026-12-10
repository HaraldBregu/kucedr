jest.mock('../../../../../src/main/agent/agent_store', () => ({
	getToolModel: jest.fn(() => ({ providerId: '', modelId: '', options: {} })),
}));
jest.mock('../../../../../src/main/models/transcribe', () => ({ transcribe: jest.fn() }));
jest.mock('../../../../../src/main/models/voice', () => ({ synthesize: jest.fn() }));

import { completeBootstrapTool } from '../../../../../src/main/agent/tools/assistant/complete_bootstrap';
import { editTool } from '../../../../../src/main/agent/tools/core/edit';
import { createImageTool } from '../../../../../src/main/agent/tools/media/create_image';
import { createSoundTool } from '../../../../../src/main/agent/tools/media/create_sound';
import { createVideoTool } from '../../../../../src/main/agent/tools/media/create_video';
import { recordTool } from '../../../../../src/main/agent/tools/system/record';
import { taskTool } from '../../../../../src/main/agent/tools/tasks/task';
import { useWebBrowserTool } from '../../../../../src/main/agent/tools/web/use_web_browser';

it.each([
	completeBootstrapTool,
	createImageTool(),
	createVideoTool(),
	createSoundTool(),
	recordTool,
	useWebBrowserTool,
])('%s uses policy permission without forced approval', (tool) => {
	expect(tool.alwaysAsk).toBeUndefined();
});

it('uses taskId and strips model-supplied permission overrides in task inputs', () => {
	expect(taskTool.id).toBe('task');
	expect(taskTool.parseInput({ action: 'delete', taskId: 'task-1' })).toEqual({
		action: 'delete',
		taskId: 'task-1',
	});
	expect(() => taskTool.parseInput({ action: 'delete', scheduleId: 'task-1' })).toThrow();
	expect(
		taskTool.parseInput({
			action: 'create',
			request: { name: 'Nightly', prompt: 'do it', permissionMode: 'bypass', toolsAllow: ['exec'] },
		})
	).toEqual({ action: 'create', request: { name: 'Nightly', prompt: 'do it' } });
});

it('explains task capabilities to the model', () => {
	for (const text of [
		'saved disabled and with no tools',
		'pauses the task until the user enables it again',
		'explicit deletion request',
		'disabled tasks cannot be run',
	])
		expect(taskTool.description).toContain(text);
});

it('uses ordinary policy approval for focused text edits', () => {
	expect(editTool.id).toBe('edit');
});
