export interface SpecialistSkill {
	readonly id: string;
	readonly version?: string;
}

export interface SpecialistManifest {
	readonly name: string;
	readonly title: string;
	readonly version: string;
	readonly description?: string;
	readonly requires?: {
		// Listed skills are the only ones offered while the specialist is on; without the list, all stay.
		readonly skills?: readonly SpecialistSkill[];
		// Intersected with the user's own tool permissions: it can remove tools, never add one.
		readonly tools?: { readonly allow?: readonly string[]; readonly deny?: readonly string[] };
	};
	readonly instructions?: 'instructions.md';
}

export interface Specialist {
	readonly manifest: SpecialistManifest;
	readonly instructions: string;
	readonly hash: string;
}

export interface SpecialistMissing {
	readonly kind: 'skill' | 'tool';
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
	// The specialist recorded for the workspace, even when its folder changed or is gone.
	readonly active?: string;
	readonly specialists: readonly SpecialistInfo[];
}
