export interface SpecialistSkill {
	readonly id: string;
	readonly version?: string;
}

export interface SpecialistModel {
	readonly providerId: string;
	readonly modelId: string;
}

export interface SpecialistManifest {
	readonly name: string;
	readonly title: string;
	readonly version: string;
	readonly description?: string;
	readonly requires?: {
		readonly skills?: readonly SpecialistSkill[];
		readonly tools?: { readonly allow?: readonly string[]; readonly deny?: readonly string[] };
		readonly mcp?: readonly string[];
	};
	readonly model?: SpecialistModel;
	readonly modes?: readonly string[];
	readonly instructions?: 'instructions.md';
}

export interface Specialist {
	readonly manifest: SpecialistManifest;
	readonly instructions: string;
	readonly hash: string;
}

export interface SpecialistMissing {
	readonly kind: 'skill' | 'tool' | 'model' | 'mcp' | 'mode';
	readonly id: string;
	readonly version?: string;
	readonly found?: string;
}

export interface SpecialistInfo extends Partial<Specialist> {
	readonly name: string;
	readonly active: boolean;
	readonly error?: string;
	readonly missing: readonly SpecialistMissing[];
}

export interface SpecialistsState {
	readonly folder: string;
	readonly active?: string;
	readonly specialists: readonly SpecialistInfo[];
}

export interface SpecialistReview {
	readonly specialist: Specialist;
	readonly exists: boolean;
	readonly missing: readonly SpecialistMissing[];
}
