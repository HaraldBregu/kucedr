import type { Coder } from '../../../../src/main/coding/coding';
import type { HostTools } from '../../../../src/main/coding/host/protocol';
import type { CodingResponseEvent, CodingRunRequest } from '../../../../src/shared/coding_types';

export type Emit = (event: Record<string, unknown>) => void;
export type Script = (request: CodingRunRequest, emit: Emit, turn: Turn) => Promise<void> | void;

export interface Turn {
	readonly request: CodingRunRequest & { system?: string; modelId?: string; toolMode?: string };
	readonly runId: string;
	readonly tools?: HostTools;
	readonly responses: { requestId: string; response: unknown }[];
	readonly answered: (requestId: string) => Promise<unknown>;
	readonly cancelled: Promise<void>;
}

export const say = (text: string): Script => (_request, emit) => emit({ type: 'text-delta', delta: text });
export const lastReport = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 1_100));

export class FakeCoder {
	readonly turns: Turn[] = [];
	script: Script = say('Done.');
	signedIn = [{ id: 'claude', type: 'claude', name: 'Claude' }];
	readonly listModels = jest.fn(async (): Promise<unknown> => ({ providers: [{ models: [{ id: 'opus', name: 'Opus' }] }] }));
	readonly deleteSession = jest.fn(async () => undefined);
	private readonly waiting = new Map<string, (response: unknown) => void>();
	private readonly stops = new Map<string, () => void>();

	readonly coder = {
		signedInHarnesses: () => this.signedIn,
		getSettings: () => ({ runtime: 'claude', modelId: '', thinkingLevel: 'medium', toolMode: 'coding' }),
		listModels: this.listModels,
		deleteSession: this.deleteSession,
		holds: () => false,
		hasSession: () => true,
		dropSession: async () => undefined,
		steer: async () => false,
		cancel: (runId: string) => {
			this.stops.get(runId)?.();
			return this.stops.has(runId);
		},
		respond: (runId: string, requestId: string, response: unknown) => {
			this.turns.find((turn) => turn.runId === runId)?.responses.push({ requestId, response });
			this.waiting.get(requestId)?.(response);
			return true;
		},
		send: async (_owner: number, runId: string, request: CodingRunRequest, listen: (event: CodingResponseEvent) => void, options?: { tools?: HostTools }) => {
			const emit: Emit = (event) => listen({ runId, sessionId: request.sessionId, projectId: 'project', ...event } as unknown as CodingResponseEvent);
			let cancelled = false;
			const turn: Turn = {
				request,
				runId,
				...(options?.tools ? { tools: options.tools } : {}),
				responses: [],
				answered: (requestId) => new Promise((resolve) => this.waiting.set(requestId, resolve)),
				cancelled: new Promise((resolve) =>
					this.stops.set(runId, () => {
						cancelled = true;
						resolve();
					})
				),
			};
			this.turns.push(turn);
			emit({ type: 'status', status: 'started' });
			await this.script(request, emit, turn);
			if (cancelled) emit({ type: 'status', status: 'cancelled' });
			return { projectId: 'project', sessionId: request.sessionId, output: '' };
		},
	} as unknown as Coder;
}
