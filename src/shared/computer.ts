// Whether the assistant may use apps on this computer, and what the system allows it.
export interface ComputerStatus {
	readonly enabled: boolean;
	// macOS only; null where the system has no such grant.
	readonly accessibility: boolean | null;
	readonly screenRecording: 'granted' | 'denied' | 'not-determined' | 'restricted' | 'unknown' | null;
}
