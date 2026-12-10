/** On or off, or a chosen theme or specialist; `null` is the default (no theme, no specialist). */
export type PresetValue = boolean | string | null;

export interface Preset {
	readonly id: string;
	readonly name: string;
	readonly description?: string;
	readonly switches: Readonly<Record<string, PresetValue>>;
}

export interface PresetChange {
	readonly id: string;
	readonly from: PresetValue;
	readonly to: PresetValue;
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
