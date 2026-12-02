// A capture record as written beside each capture (see browser/record.ts).
export interface CaseCapture {
	readonly id: string;
	readonly file: string;
	readonly sha256: string;
	readonly kind: string;
	readonly url: string;
	readonly title: string;
	readonly time: string;
	readonly route: string;
	readonly proxy?: string;
	readonly chat?: string;
	readonly by: string;
}

export interface CaseInfo {
	readonly captures: readonly CaseCapture[];
	readonly log: { readonly entries: number; readonly ok: boolean; readonly brokenAt?: number };
}

export interface BundleCheck {
	readonly ok: boolean;
	readonly files: number;
	readonly logEntries: number;
	// The last log entry a timestamp token signs; the chain fixes every entry before it too.
	readonly stampedThrough: number | null;
	readonly problems: readonly string[];
}

// The outside services a case was set up with; keys are never sent to the window.
export interface CaseServices {
	readonly screening: 'opensanctions' | null;
	readonly scanning: 'urlscan' | 'virustotal' | null;
}
