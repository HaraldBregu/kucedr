import type {
	CoderInteraction,
	CoderInteractionResponse,
	CodingAuthEvent,
	CodingAccount,
	CodingAuthStatus,
	CodingCommand,
	CodingFile,
	CodingModel,
	CodingModes,
	CodingThinkingLevel,
} from '../../../shared/coding_types';
import type { Phrases } from '../../phrase';
import type { HarnessEvent } from '../harness/types';

export interface HostModel {
	readonly provider: string;
	readonly id: string;
	readonly apiKey: string;
	readonly baseUrl?: string;
}

// A skill Kucedr offers the agent: one folder with a SKILL.md, the same folder for every harness.
export interface HostSkill {
	readonly name: string;
	readonly description: string;
	readonly version?: string;
	readonly folder: string;
}

// A tool of the app's as a coding agent is told of it.
export interface ToolShape {
	readonly name: string;
	readonly description: string;
	readonly inputSchema: { readonly type: 'object'; readonly [key: string]: unknown };
}

// The app's own tools for the bot an agent works as, such as the one that sends another bot a message: what they are, and where the
// app answers a call of one, in MCP, under a token.
export interface HostTools {
	readonly url: string;
	readonly token: string;
	readonly list: readonly ToolShape[];
}

export interface HostRun extends CodingModes {
	readonly type: 'run';
	readonly entry: string;
	readonly cwd: string;
	readonly input: string;
	readonly files?: readonly CodingFile[];
	readonly home: string;
	readonly sessionId?: string;
	readonly readOnly: boolean;
	readonly fullAccess: boolean;
	readonly thinking: CodingThinkingLevel;
	readonly modelId?: string;
	readonly defaultModel?: boolean;
	readonly model?: HostModel;
	readonly apiKey?: string;
	readonly skills?: readonly HostSkill[];
	/** Added to the agent's own system prompt, each agent in the place it has for that. */
	readonly system?: string;
	/** The app's own tools, which run without asking, as the app has its own rules for them. */
	readonly tools?: HostTools;
	readonly env: Record<string, string>;
	/** Folders and files with Kucedr's keys and sign-ins, which the agent's read tools may not open. */
	readonly hidden: readonly string[];
	/** Folders the workspace excludes, which the agent neither reads nor changes. */
	readonly excluded?: readonly string[];
}

// Everything but a turn: install check, models and account, sign-in and out, and session cleanup.
export interface HostCall {
	readonly type: 'call';
	readonly entry: string;
	readonly method: 'catalog' | 'commands' | 'login' | 'logout' | 'deleteSession';
	readonly home: string;
	readonly apiKey?: string;
	readonly sessionId?: string;
	readonly account?: string;
	readonly terminal?: boolean;
}

export type ToHost =
	| { readonly type: 'phrases'; readonly texts: Phrases }
	| HostRun
	| HostCall
	| { readonly type: 'approval'; readonly requestId: string; readonly response: CoderInteractionResponse }
	| { readonly type: 'steer'; readonly id: string; readonly text: string }
	| { readonly type: 'abort' };

export type FromHost =
	| { readonly type: 'event'; readonly event: HarnessEvent }
	| { readonly type: 'auth'; readonly event: CodingAuthEvent }
	| { readonly type: 'session'; readonly id: string }
	| { readonly type: 'approve'; readonly requestId: string; readonly request: CoderInteraction }
	| { readonly type: 'steered'; readonly id: string; readonly taken: boolean }
	| { readonly type: 'done'; readonly output: unknown }
	| { readonly type: 'error'; readonly message: string };

// The process an agent runs in, a utility process of the app or one of the agents daemon (daemon/agents.ts), which goes on when
// the app closes; exit: it went without a word.
export type FromChild = FromHost | { readonly type: 'exit'; readonly code: number | null };
export interface HostChild {
	listen(heard: (message: FromChild) => void): void;
	post(message: ToHost): void;
	/** Ends it with every process it started. */
	end(): Promise<void> | void;
}

// What an SDK adapter gets from the host: events out, approvals, questions and steering in.
export interface HostIO {
	readonly signal: AbortSignal;
	emit(event: HarnessEvent): void;
	auth(event: CodingAuthEvent): void;
	saveSession(id: string): void;
	approve(toolName: string, input: unknown): Promise<boolean>;
	ask(request: CoderInteraction): Promise<CoderInteractionResponse>;
	/** The listener returns false once the turn is ending and can no longer act on a correction. */
	onSteer(listener: (text: string) => boolean): void;
	/** Ends the commands the agent's own processes started; call it before ending those processes. */
	reap(): Promise<void>;
}

// What a sign-in ends with. An API key given at sign-in goes to Kucedr's credentials, not to the agent.
export type AgentLogin = CodingAuthStatus & { readonly apiKey?: string };

export type SdkAdapter = (run: HostRun, io: HostIO) => Promise<string>;

export interface AgentCatalog {
	readonly account?: 'oauth' | 'api_key';
	readonly accounts?: readonly CodingAccount[];
	/** Signed in outside Kucedr, so Settings offers no Sign in or Sign out. */
	readonly managed?: boolean;
	readonly models: readonly CodingModel[];
}

// What an agent plugin's entry exports by default. `check` confirms the agent is installed and
// signed in; agents with their own models and accounts export `catalog`, `login` and `logout`.
// `logout` with an account signs out of that one provider only, and `catalog` with terminal, which only Claude heeds, tells what the
// user's own Claude Code offers with their own sign-in.
export interface AgentModule {
	readonly run: SdkAdapter;
	readonly check?: (home: string) => Promise<void>;
	readonly catalog?: (home: string, apiKey?: string, terminal?: boolean) => Promise<AgentCatalog>;
	/** The agent's own slash commands, for agents that take them as a message. */
	readonly commands?: (home: string, apiKey?: string) => Promise<CodingCommand[]>;
	readonly login?: (home: string, apiKey: string | undefined, io: HostIO) => Promise<AgentLogin>;
	readonly logout?: (home: string, account?: string) => Promise<void>;
	readonly deleteSession?: (home: string, id: string) => Promise<void>;
}
