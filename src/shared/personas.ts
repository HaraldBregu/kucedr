export interface PersonaSkill {
	readonly id: string;
	readonly version?: string;
}

export interface PersonaModel {
	readonly providerId: string;
	readonly modelId: string;
}

/** What a persona names in `requires` (must be installed to turn it on) or `prefers` (used when installed). */
export interface PersonaRefs {
	readonly apps?: readonly string[];
	readonly modes?: readonly string[];
	readonly scripts?: readonly string[];
	readonly skills?: readonly PersonaSkill[];
	readonly mcp?: readonly string[];
	/** The first installed one is the workspace's default chat model, required before preferred. */
	readonly models?: readonly PersonaModel[];
}

export const PERSONA_REF_KINDS = ['apps', 'modes', 'scripts', 'skills', 'mcp', 'models'] as const;

export interface PersonaManifest {
	readonly name: string;
	readonly title: string;
	readonly version: string;
	readonly description?: string;
	readonly requires?: PersonaRefs;
	readonly prefers?: PersonaRefs;
	/** `<plugin id>/<theme id>`, used by this workspace's windows while the persona is on and the theme is installed. */
	readonly theme?: string;
	readonly instructions?: 'instructions.md';
}

export interface Persona {
	readonly manifest: PersonaManifest;
	readonly instructions: string;
	readonly hash: string;
}

export interface PersonaMissing {
	readonly kind: 'skill' | 'model' | 'mcp' | 'mode' | 'app' | 'script';
	readonly id: string;
	readonly version?: string;
	readonly found?: string;
}

export interface PersonaInfo extends Partial<Persona> {
	readonly name: string;
	/** The plugin that ships it; absent for the user's own. */
	readonly plugin?: string;
	readonly active: boolean;
	readonly error?: string;
	readonly missing: readonly PersonaMissing[];
}

export interface PersonasState {
	readonly folder: string;
	readonly active?: string;
	readonly personas: readonly PersonaInfo[];
}

export interface PersonaReview {
	readonly persona: Persona;
	readonly exists: boolean;
	readonly missing: readonly PersonaMissing[];
}
