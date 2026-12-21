export interface VpnLocation {
	readonly id: string;
	readonly name: string;
}

export type VpnState =
	| { readonly status: 'disconnected' }
	| { readonly status: 'connecting'; readonly location: VpnLocation }
	| { readonly status: 'connected'; readonly location: VpnLocation; readonly proxy: string }
	| { readonly status: 'error'; readonly location?: VpnLocation; readonly reason: string };

// A vendor adapter. A connected provider exposes a proxy (socks5://, http:// or https:// on this
// machine) that carries only the traffic sent to it; it never changes the device's own routing.
export interface VpnProvider {
	readonly id: string;
	readonly name: string;
	locations(): Promise<readonly VpnLocation[]>;
	connect(locationId: string): Promise<void>;
	disconnect(): Promise<void>;
	state(): VpnState;
	onState(listener: (state: VpnState) => void): () => void;
}

export interface VpnStatus {
	readonly provider: { readonly id: string; readonly name: string } | null;
	readonly state: VpnState;
}
