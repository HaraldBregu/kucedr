import type { AgentsDaemon } from '../../daemon/client';
import type { AgentLogin, HostModel, HostSkill, HostTools } from '../host/protocol';
import type {
	CodingSettings,
	CodingResponseEvent,
	CodingCatalog,
	CodingCommand,
	CodingFile,
	CodingModes,
	CodingAuthEvent,
	CoderInteraction,
	CoderInteractionResponse,
} from '../../../shared/coding_types';
import type { AuthenticationType } from '../../../shared/provider_types';

export type SdkSetup = { readonly entry: string } & (
	| {
			readonly setup: 'model';
			model(settings: CodingSettings): HostModel | undefined;
			catalog(): CodingCatalog;
	  }
	| { readonly setup: 'key' }
	| { readonly setup?: undefined }
);

export interface HarnessOptions {
	readonly directory: string;
	readonly name: string;
	readonly provider: {
		readonly id: string;
		readonly name: string;
		readonly authentication?: AuthenticationType;
	};
	readonly sdk?: SdkSetup;
	readonly environment: () => Promise<Record<string, string>>;
	readonly getApiKey: () => string | undefined;
	/** Runs the turns that go on when the app closes. */
	readonly daemon?: AgentsDaemon;
}

type StripContext<T> = T extends unknown ? Omit<T, 'runId' | 'projectId' | 'sessionId'> : never;
export type HarnessEvent = StripContext<CodingResponseEvent>;

export interface HarnessContext {
	readonly projectId: string;
	readonly cwd: string;
	readonly settings: CodingSettings;
	readonly nativeSessionId?: string;
	readonly defaultModel?: boolean;
	/** The skills this run offers the agent. */
	readonly skills: readonly HostSkill[];
	/** Added to the agent's own system prompt for this turn. */
	readonly system?: string;
	/** The app's own tools for the bot the agent works as. */
	readonly tools?: HostTools;
	/** Images and PDFs sent with the input. */
	readonly files?: readonly CodingFile[];
	readonly modes?: CodingModes;
	/** Folders the workspace excludes, which the agent neither reads nor changes. */
	readonly excluded?: readonly string[];
	/** The turn goes on in the agents daemon when the app closes, under this id; attach: it runs there already. */
	readonly held?: { readonly id: string; readonly attach: boolean };
	readonly signal: AbortSignal;
	readonly emit: (event: HarnessEvent) => void;
	readonly approve: (request: CoderInteraction) => Promise<CoderInteractionResponse>;
	readonly saveSession: (id: string) => Promise<void>;
	/** The harness hands over how it takes a correction while its turn runs; false: the turn could not take it. */
	readonly onSteer: (steer: (text: string) => Promise<boolean>) => void;
}

export interface CodingHarness {
	run(input: string, context: HarnessContext): Promise<string>;
	listModels(terminal?: boolean): Promise<CodingCatalog>;
	listCommands?(): Promise<CodingCommand[]>;
	deleteSession?(id: string): Promise<void>;
	connect?(
		signal: AbortSignal,
		emit: (event: CodingAuthEvent) => void,
		ask: (event: Extract<CodingAuthEvent, { type: 'prompt' }>) => Promise<string>
	): Promise<AgentLogin>;
	disconnect?(account?: string): Promise<void>;
	destroy?(): void;
}
