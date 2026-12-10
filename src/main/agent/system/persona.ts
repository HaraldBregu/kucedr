import type { Persona } from '../../../shared/personas';
import { wanted } from '../../personas/wanted';

const KINDS = [
	['skills', 'Skills'],
	['mcp', 'MCP servers'],
	['apps', 'Apps'],
	['scripts', 'Scripts'],
	['modes', 'Modes'],
] as const;

export function addPersonaPrompt(prompt: string, persona?: Persona): string {
	if (!persona) return prompt;
	const { title } = persona.manifest;
	const preferred = KINDS.flatMap(([kind, label]) => {
		const ids = wanted(persona.manifest, kind)?.map((entry) => (typeof entry === 'string' ? entry : entry.id));
		return ids?.length ? [`- ${label}: ${ids.join(', ')}`] : [];
	});
	return [
		prompt,
		`## Persona: ${title}`,
		`The user turned on the "${title}" persona for this workspace. Everything installed stays available; the persona only says what to reach for first. It cannot grant tools or permissions, and the user's own requests come first.`,
		...(preferred.length > 0
			? [`Prefer these when they fit the request, and use anything else when it serves the user better:\n${preferred.join('\n')}`]
			: []),
		...(persona.instructions ? [`<persona_instructions>\n${persona.instructions}\n</persona_instructions>`] : []),
	].join('\n\n');
}
