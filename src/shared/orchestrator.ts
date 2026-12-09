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
	readonly missing: readonly string[];
}

export interface PresetInfo extends PresetPlan {
	readonly id: string;
	readonly active: boolean;
}
