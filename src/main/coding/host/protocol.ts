import type { CodingThinkingLevel } from '../../../shared/coding_types';
import type { HarnessEvent } from '../harness/types';

export interface HostModel {
	readonly provider: string;
	readonly id: string;
	readonly apiKey: string;
	readonly baseUrl?: string;
}

export interface HostRun {
	readonly type: 'run';
	readonly entry: string;
	readonly cwd: string;
	readonly input: string;
	readonly home: string;
	readonly sessionId?: string;
	readonly readOnly: boolean;
	readonly thinking: CodingThinkingLevel;
	readonly model?: HostModel;
	readonly apiKey?: string;
	readonly env: Record<string, string>;
}

export interface HostCheck {
	readonly type: 'check';
	readonly entry: string;
	readonly cwd: string;
}

export type ToHost =
	| HostRun
	| HostCheck
	| { readonly type: 'approval'; readonly requestId: string; readonly approved: boolean }
	| { readonly type: 'steer'; readonly text: string }
	| { readonly type: 'abort' };

export type FromHost =
	| { readonly type: 'event'; readonly event: HarnessEvent }
	| { readonly type: 'session'; readonly id: string }
	| { readonly type: 'approve'; readonly requestId: string; readonly toolName: string; readonly input: unknown }
	| { readonly type: 'done'; readonly output: string }
	| { readonly type: 'error'; readonly message: string };

// What an SDK adapter gets from the host: events out, approvals and steering in.
export interface HostIO {
	readonly signal: AbortSignal;
	emit(event: HarnessEvent): void;
	saveSession(id: string): void;
	approve(toolName: string, input: unknown): Promise<boolean>;
	onSteer(listener: (text: string) => void): void;
}

export type SdkAdapter = (run: HostRun, io: HostIO) => Promise<string>;

// What an agent plugin's entry exports by default. `check` confirms the agent is installed and signed in.
export interface AgentModule {
	readonly run: SdkAdapter;
	readonly check?: (cwd: string) => Promise<void>;
}
