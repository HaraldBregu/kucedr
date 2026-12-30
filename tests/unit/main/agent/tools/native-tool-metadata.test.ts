import { taskTool } from '../../../../../src/main/agent/tools/tasks/task';

it('uses taskId and strips what the model may not set in task inputs', () => {
	expect(taskTool.id).toBe('task');
	expect(taskTool.parseInput({ action: 'delete', taskId: 'task-1' })).toEqual({
		action: 'delete',
		taskId: 'task-1',
	});
	expect(
		taskTool.parseInput({
			action: 'create',
			request: { name: 'Nightly', prompt: 'do it', permissionMode: 'bypass', pending: false, workspaceId: 'other', toolsAllow: ['bash'] },
		})
	).toEqual({ action: 'create', request: { name: 'Nightly', prompt: 'do it', toolsAllow: ['bash'] } });
});

it('explains task capabilities to the model', () => {
	for (const text of [
		"A task you create waits for the user's approval",
		"changing its prompt, start, toolsAllow, skills, mcp, folder, model, ceilings or propose makes it wait for the user's approval again",
		'explicit deletion request',
		'a task waiting for approval cannot be run',
	])
		expect(taskTool.description).toContain(text);
});
