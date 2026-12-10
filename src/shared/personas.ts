export interface PersonaSkill {
	readonly id: string;
	readonly version?: string;
}

export interface PersonaModel {
	readonly providerId: string;
	readonly modelId: string;
}

export interface PersonaManifest {
	readonly name: string;
	readonly title: string;
	readonly version: string;
	readonly description?: string;
	readonly requires?: {
		readonly skills?: readonly PersonaSkill[];
		readonly tools?: { readonly allow?: readonly string[]; readonly deny?: readonly string[] };
		readonly mcp?: readonly string[];
	};
	readonly model?: PersonaModel;
	readonly modes?: readonly string[];
	readonly instructions?: 'instructions.md';
}

export interface Persona {
	readonly manifest: PersonaManifest;
	readonly instructions: string;
	readonly hash: string;
}

export interface PersonaMissing {
	readonly kind: 'skill' | 'tool' | 'model' | 'mcp' | 'mode';
	readonly id: string;
	readonly version?: string;
	readonly found?: string;
}

export interface PersonaInfo extends Partial<Persona> {
	readonly name: string;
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
