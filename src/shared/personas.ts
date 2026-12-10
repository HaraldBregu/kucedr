export interface PersonaSkill {
	readonly id: string;
	readonly version?: string;
}

/** What a persona model is for: `text` is the chat model, the rest follow Settings → Models. */
export const PERSONA_MODEL_KINDS = [
	'text',
	'voice',
	'transcribe',
	'realtime',
	'realtimeVoice',
	'image',
	'sound',
	'video',
] as const;

export type PersonaModelKind = (typeof PERSONA_MODEL_KINDS)[number];

export interface PersonaModel {
	readonly providerId: string;
	readonly modelId: string;
	/** Defaults to `text`. */
	readonly kind?: PersonaModelKind;
	/** The plugin that provides the model's provider, when it is not obvious from `providerId`. */
	readonly plugin?: string;
}

/** Something a persona names, whether it is installed, and the plugin that brings it. */
export interface PersonaDependency {
	readonly kind: 'model' | 'skill' | 'mcp' | 'mode' | 'app' | 'script' | 'theme';
	readonly id: string;
	readonly modelKind?: PersonaModelKind;
	readonly required: boolean;
	readonly installed: boolean;
	readonly plugin?: { readonly id: string; readonly name?: string; readonly installed: boolean };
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
	readonly dependencies?: readonly PersonaDependency[];
	/** The plugin that ships it; absent for the user's own. */
	readonly plugin?: { readonly id: string; readonly name: string };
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
