// A preset names existing switches and the value each takes while it is on; it provides nothing itself.
export interface Preset {
	readonly id: string;
	readonly switches: Readonly<Record<string, boolean>>;
}

export interface PresetChange {
	readonly id: string;
	readonly from: boolean;
	readonly to: boolean;
}

export interface PresetPlan {
	readonly changes: readonly PresetChange[];
	// Switches the preset names that this installation does not have.
	readonly missing: readonly string[];
}

// For a preset that is on, `changes` is what it changed and turning it off puts back.
export interface PresetInfo extends PresetPlan {
	readonly id: string;
	readonly active: boolean;
}
