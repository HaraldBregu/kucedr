const TASK_TOOL_IDS = ['task'];

export function requestedTaskTools(message: string): string[] {
	const normalized = message.toLocaleLowerCase();
	if (!/\b(task|tasks|automation|automations|schedule|scheduled|schdeuled)\b/u.test(normalized))
		return [];
	return TASK_TOOL_IDS;
}
