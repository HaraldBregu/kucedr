export interface BrowserSource {
	readonly id: string;
	readonly app: string;
	readonly profile: string;
	readonly folder: string;
	readonly kinds: readonly ('bookmarks' | 'history')[];
	readonly used: number;
	// Its sign-ins can be brought over on this system.
	readonly signIns?: boolean;
	readonly closed?: boolean;
}

export interface BrowserPlace {
	readonly url: string;
	readonly title: string;
	// For a bookmark: its folder path, such as "Work/Projects"; none at the top level.
	readonly folder?: string;
}

export interface BrowserVisit extends BrowserPlace {
	readonly visits: number;
	readonly last: number;
}

export interface BrowserImportKinds {
	readonly bookmarks: boolean;
	readonly history: boolean;
	readonly settings: boolean;
	// Sign-ins (cookies), from browsers found on this computer only.
	readonly signIns?: boolean;
}

export interface BrowserImportRequest extends BrowserImportKinds {
	readonly sources: readonly string[];
}

export interface BrowserImportPick extends BrowserImportKinds {
	readonly folder: boolean;
}

export interface BrowserImportSummary {
	readonly bookmarks: number;
	readonly history: number;
	readonly search?: string;
	readonly signIns?: number;
	readonly errors: readonly string[];
}

export interface BrowserLogin {
	readonly id: string;
	readonly url: string;
	readonly username: string;
	readonly savedFor?: string;
	readonly lastUsed?: number;
}

// An empty password keeps the one saved.
export interface BrowserLoginChange {
	readonly url: string;
	readonly username: string;
	readonly password: string;
}

export const ADDRESS_FIELDS = [
	'name',
	'organization',
	'email',
	'tel',
	'street',
	'city',
	'region',
	'postal',
	'country',
] as const;

export type BrowserAddressField = (typeof ADDRESS_FIELDS)[number];

export type BrowserAddressValues = Partial<Record<BrowserAddressField, string>>;

export interface BrowserAddress extends BrowserAddressValues {
	readonly id: string;
}

export interface BrowserPasswordStatus {
	readonly available: boolean;
	readonly count: number;
	// The system keystore that seals the store key, e.g. macOS Keychain.
	readonly keystore: string;
	readonly check: import('./lock').UserCheck;
	// A check passed less than a minute ago, so the next one is not asked.
	readonly verified: boolean;
	// The optional primary password: whether it is set, the store is locked, Touch ID may open it.
	readonly primary: { readonly set: boolean; readonly locked: boolean; readonly touch: boolean };
	readonly touchIdAvailable: boolean;
}

export interface BrowserLibraryCounts {
	readonly bookmarks: number;
	readonly history: number;
	readonly search: string;
}
