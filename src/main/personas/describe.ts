import type { PersonaMissing } from '../../shared/personas';

export function describeMissing({ kind, id, version, found }: PersonaMissing): string {
	if (kind === 'model') return `The model ${id} is not installed.`;
	if (kind === 'mcp') return `The MCP server ${id} is not installed and configured.`;
	if (kind === 'mode') return `The mode ${id} is not installed.`;
	if (kind === 'app') return `The app ${id} is not installed.`;
	if (kind === 'script') return `The script ${id} is not installed.`;
	if (kind === 'tool') return `Its skills need the ${id} tool, which its own tool list removes.`;
	if (found === undefined)
		return `The skill ${[id, version].filter(Boolean).join(' ')} is not installed.`;
	return found
		? `The skill ${id} is version ${found}, and it needs ${version}.`
		: `The skill ${id} has no version, and it needs ${version}.`;
}
