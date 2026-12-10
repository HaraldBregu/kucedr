export interface Preset {
	readonly id: string;
	readonly name: string;
	readonly description?: string;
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
	readonly name: string;
	readonly description?: string;
	readonly custom: boolean;
	readonly switches: readonly string[];
	readonly active: boolean;
}

export interface PresetOption {
	readonly id: string;
	readonly name?: string;
}
