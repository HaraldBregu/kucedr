// The address of the background tasks: the list alone, with a task open, or with one of its sessions open too.
export const TASK_ROUTE = '/tasks/:taskId?/:sessionId?';

export const taskPath = (task?: string, session?: string): string =>
	['/tasks', ...[task, session].filter((part) => part !== undefined).map(encodeURIComponent)].join('/');
