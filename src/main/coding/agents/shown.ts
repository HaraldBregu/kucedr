// The field each tool acts on: Pi's, then Cline's, then Claude's.
const FIELDS: Readonly<Record<string, string>> = {
	bash: 'command',
	powershell: 'command',
	edit: 'path',
	write: 'path',
	editor: 'path',
	apply_patch: 'input',
	Bash: 'command',
	Edit: 'file_path',
	Write: 'file_path',
	MultiEdit: 'file_path',
	NotebookEdit: 'notebook_path',
	WebFetch: 'url',
	WebSearch: 'query',
	Agent: 'prompt',
};

// What an approval card says a call does: the field its tool acts on, and the whole call when that is missing or not known. A call can
// carry other fields, which its tool drops, so one of those is never shown in its place.
export function shown(toolName: string, input: unknown): string {
	const field = FIELDS[toolName];
	const value = field ? (input as Record<string, unknown> | null)?.[field] : undefined;
	return typeof value === 'string' ? value : JSON.stringify(input ?? {});
}
