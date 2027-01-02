// The functions of the main agent's bot tool. Each has a permission of its own in Settings, under the id bot_ and the action.
export const BOT_FUNCTIONS: readonly string[] = ['create', 'update', 'delete', 'task', 'list', 'show', 'read', 'status', 'send', 'run', 'answer', 'type', 'stop'].map(
	(action) => `bot_${action}`
);
