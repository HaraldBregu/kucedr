export function startsBackgroundRecorder(call: import('../types').ToolCall): boolean {
	const start =
		(call.name === 'application' && call.args.action === 'record_start') ||
		(call.name.startsWith('record_') && call.args.action === 'start');
	if (!start || call.result?.isError) return false;
	if (typeof call.result?.content !== 'string') return false;
	try {
		const result = JSON.parse(call.result.content) as { id?: unknown };
		return typeof result.id === 'string' && result.id.length > 0;
	} catch {
		return false;
	}
}
