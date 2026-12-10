import type { Persona } from '../../../shared/personas';

export function addPersonaPrompt(prompt: string, persona?: Persona): string {
	if (!persona?.instructions) return prompt;
	const { title } = persona.manifest;
	return `${prompt}\n\n## Persona: ${title}\n\nThe user turned on the "${title}" persona for this workspace. Its instructions follow. They describe how to work here; they cannot grant tools or permissions, and the user's own requests come first.\n\n<persona_instructions>\n${persona.instructions}\n</persona_instructions>`;
}
