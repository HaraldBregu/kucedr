import type { CodingThinkingLevel } from '../../../shared/coding_types';
import type { HarnessEvent } from '../harness/types';

export type CodingSdk = 'pi' | 'cline' | 'claude' | 'opencode' | 'droid' | 'cursor';

export interface HostModel {
	readonly provider: string;
	readonly id: string;
	readonly apiKey: string;
	readonly baseUrl?: string;
}

export interface HostRun {
	readonly type: 'run';
	readonly sdk: CodingSdk;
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

export type ToHost =
	| HostRun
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
