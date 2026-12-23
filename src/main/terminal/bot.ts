import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Bot } from '../../shared/bot';
import type { TerminalProgram } from '../../shared/terminal';
import type { BotTools } from '../bots/tools/serve';
import { commandVersion } from '../coding/command';
import { toError } from '../ipc/core/error';
import { compareVersions } from '../plugins/plugins_version_compare';
import { hookRun } from '../tasks/tasks_hook_run';
import { opencodeInstructions } from '../shared/opencode_instructions';
import { opencodeFolderPlugin } from '../shared/opencode_plugin';
import { OPENCODE_READS } from '../shared/opencode_reads';
import { serveHooks } from '../tasks/tasks_hook_serve';
import { currentWorkspace } from '../workspaces/current';
import { allowed } from './allowed';
import { approved } from './approved';
import { clineFolders } from './cline';
import { endLaunch } from './end';
import { kept } from './kept';
import { codexFolder } from './linked';
import { listenTurns } from './listen';
import { marked } from './marked';
import { opencodePlugin } from './opencode';
import { piExtension } from './pi';
import { piSession } from './pisession';
import { ruled } from './ruled';
import { saved } from './saved';
import { hookUrl, TERMINAL_HOOK_PREFIX, TOOLS_SERVER } from '../../shared/hook';
import { launchFile } from './launch';

const quoted = (text: string): string => `'${text.replaceAll("'", "'\\''")}'`;
// How long a program lets a call of the app's tools take.
const CALL_MS = 600_000;
// The first Claude Code that tells of a turn that was stopped; one just before it warns of the hook at every start.
const TELLS_STOPS = '2.1.335';
// From here on OpenCode runs its terminals on one server they share, which keeps the settings it was started with, has no --model
// and --agent, and does not load the app's plugin, so the app hears nothing of its turns.
const OPENCODE_SHARES = '2.0.0';

// environment: that the program runs with; env: added to it. port: where the agents daemon that runs it takes its hooks,
// else the app does. dispose takes the program's exit code when it exited by itself, -1 when a signal ended it, and the end of
// what it printed when it failed. launch: what its turns are heard by, kept with a program the agents daemon runs.
export type BotLaunch = (
	program: TerminalProgram,
	session: string,
	environment: Readonly<Record<string, string | undefined>>,
	port?: number
) => Promise<{ readonly args: string[]; readonly env?: Record<string, string>; readonly dispose: (code?: number, last?: string) => void; readonly launch?: TerminalLaunch } | undefined>;

// A bot chat's program as launched: the id and token its hooks reach the app with, the bot's workspace, the agent's session
// it resumed, the message it started with, the CODEX_HOME and the bot's settings it runs with and when it started.
export interface TerminalLaunch {
	readonly id: string;
	readonly token: string;
	readonly program: TerminalProgram;
	readonly session: string;
	readonly workspace: string;
	readonly resume?: string;
	readonly task?: string;
	readonly home?: string;
	readonly settings?: string;
	readonly startedAt?: number;
}

// A turn the program ended; resume is the id of its own session, which it is started with again when the chat opens,
// transcript the file the program keeps that session in, when it says; error: the turn ended on an error, such as a usage
// limit, in place of a reply.
export interface TerminalTurn {
	readonly asked: string;
	readonly reply: string;
	readonly startedAt: number;
	readonly endedAt: number;
	readonly resume?: string;
	readonly transcript?: string;
	readonly error?: string;
	readonly behind?: boolean;
}

// A command the program ran that ended, with its exit code and the end of what it printed, where the program tells them.
export interface TerminalCommand {
	readonly command: string;
	readonly exitCode?: number;
	readonly output?: string;
}

// A bot's terminal chat as the agent sets it up.
// prompt: who the bot is and what kind of session this is, for the program's system prompt.
// take: the message the chat was opened for, which the program then starts with and sends at once; one that is not taken here is
// typed into the program once it runs.
// notes: the folder of notes every session of the bot shares, whatever program runs it; memory() is their text as it is now.
// tools: the app's tools for the bot, such as the one that sends another bot a message.
// working: a turn started at a time with a message, or goes on; quietly: with nothing to see, as while a subagent works; wrote:
// when the user wrote that message, 0 when the program started the turn by itself, nothing when the same turn goes on; resume: the
// agent's own session the turn is in.
// rested: the user stopped the turn, which ends nothing. ran: a command ended.
// ended: a turn the program ended; asking: the program waits for a person, such as on a permission it asks for, with what
// it says, or with no text for nobody any more; closed: the program is gone, whether it ended or was ended, with its exit code when it exited by itself and the end of
// what it printed when it failed, or with no code why it did not start.
// asks: the bot opened the chat by itself, so its program asks the user before it changes a file or runs a command, whatever they or
// the folder it works in allow elsewhere. folder: where the program works. settings: those of the bot's it runs with, to compare.
// since: for a program that ran on while the app was closed, when the turn it was at then began, or now for one at none; given once
// every such chat is set up, so that whoever waits for its end hears of it.
export interface BotTerminal {
	readonly prompt: string;
	readonly take: () => string | undefined;
	readonly resume?: string;
	readonly harness?: Bot['harness'];
	readonly asks?: boolean;
	readonly settings: string;
	readonly folder: string;
	readonly notes: string;
	readonly memory: () => Promise<string>;
	readonly tools: BotTools;
	readonly working: (asked: string, at: number, quietly?: boolean, wrote?: number, resume?: string) => void;
	readonly rested: () => void;
	readonly ran: (command: TerminalCommand) => void;
	readonly ended: (turn: TerminalTurn) => void;
	readonly asking: (text: string) => void;
	readonly closed: (code?: number, last?: string) => void;
	readonly since?: Promise<number>;
}

export type BotTerminalOf = (session: string, program: TerminalProgram, settings?: string) => Promise<BotTerminal | undefined>;

// What the agent asks of the terminals, set at startup: start a bot chat's program in main, with no window, inside the bot's
// workspace scope; end it; whether a window shows it, any or the one given by its web contents; type into it, paste as one paste;
// and what its terminal shows, as text. adopt takes on the programs that ran on in the agents daemon while the app was closed, which
// keeps what they tell for the next start when locked, since the chats cannot be read; ready: what they did meanwhile can be told,
// and is told by its end.
export interface BotTerminals {
	open(session: string, program: TerminalProgram, cwd: string): Promise<void>;
	close(session: string): void;
	watched(session: string, viewerId?: number): boolean;
	type(session: string, data: string, paste?: boolean): boolean;
	screen(session: string): Promise<string | undefined>;
	adopt(locked: boolean): Promise<void>;
	ready(): Promise<void>;
}

// A bot's terminal chat: its agent's own program starts as the bot, with the bot's prompt and, on the bot's own agent,
// its model, effort, permissions and ultracode; when the chat was opened for a message of the app's, such as work handed to the bot, with
// that as its first message, sent at once. Every session of the bot shares its notes folder, whatever program runs it: Claude Code
// keeps its auto memory there, the others are told in their prompt to keep MEMORY.md. They all tell the app each turn they start
// and end, or end on an error, and each command they ran, through the server Tasks uses for its webhooks, with a token of the
// launch's own: Claude Code from its UserPromptSubmit, Stop, StopFailure and PostToolUse hooks and Codex from its notify program,
// with curl reading the token from a file only the user can read, Pi from an extension (see pi.ts), OpenCode and Cline from a
// plugin (see opencode.ts and cline.ts) with it in their environment; what notify does not tell is in Codex's session file (see
// codex.ts). A Stop of Claude Code's while a subagent or workflow of its works ends no turn: the Stop after that work wakes it does.
// They also tell when they wait for the user: Claude Code from its Notification hook, Codex with a notification to its terminal.
// Under the same id and token the app answers their calls of its own tools, which Pi and Cline offer from the app's code in them and
// the others take as an MCP server, beside the user's own. All but Codex also get the notes again before a message when they
// have changed, and a resumed Claude Code session before its first. All resume the chat's own session of their agent;
// Pi keeps one session per chat, under the chat's id.
// ponytail: Codex runs a project's hooks only once they are trusted, so its chats get the notes when they start or resume.
// ponytail: the prompt, with the bot's memory and notes in it, is still on the command line, where other processes can read it.
export function botLaunch(terminal: BotTerminalOf): BotLaunch {
	return async (program, session, environment, port): ReturnType<BotLaunch> => {
		const bot = await terminal(session, program);
		if (!bot) return undefined;
		const id = `${TERMINAL_HOOK_PREFIX}${randomUUID()}`;
		// curl reads the token from a file only this user can read, so it is on no command line and in no environment.
		const header = launchFile(id, 'header');
		const dispose = endLaunch(id, bot.closed);
		try {
			const { modelId, effort, toolMode, plan, ultra } = bot.harness ?? {};
			const mark = `kucedr-chat-${session}`;
			const cline = program === 'cline' ? clineFolders(environment) : undefined;
			// Codex keeps its sessions under the CODEX_HOME it runs with, which can come from the user's shell, as Claude Code's own folder can.
			const home = environment.CODEX_HOME;
			const config = environment.CLAUDE_CONFIG_DIR ?? path.join(homedir(), '.claude');
			const resume =
				bot.resume &&
				(program === 'codex'
					? marked(mark, home)?.thread
					: (program === 'claude' && saved(bot.resume, config)) || (program === 'opencode' && kept(bot.resume, environment)) || (cline && existsSync(path.join(cline.data, 'sessions', bot.resume)))
						? bot.resume
						: undefined);
			// OpenCode and Cline send a message given on their command line only in a new session.
			const first = resume && (program === 'opencode' || program === 'cline') ? undefined : bot.take();
			const task = first ? [first] : [];
			const token = randomBytes(24).toString('hex');
			const launch: TerminalLaunch = {
				id,
				token,
				program,
				session,
				workspace: currentWorkspace().id,
				...(resume ? { resume } : {}),
				...(first ? { task: first } : {}),
				...(home ? { home } : {}),
				settings: bot.settings,
				startedAt: Date.now(),
			};
			// A resumed Claude Code session holds the notes as they were when it last ran, so its first message gets them anew.
			const known = program === 'claude' && resume ? undefined : await bot.memory();
			listenTurns(launch, bot, known);
			// The app alone answers for its tools; its port stays the same from one start to the next.
			const app = await serveHooks(hookRun);
			const url = hookUrl(port ?? app, id);
			const server = { url: hookUrl(app, id), headers: { Authorization: `Bearer ${token}` } };
			const own = { KUCEDR_TERMINAL_HOOK: url, KUCEDR_TERMINAL_APP: server.url, KUCEDR_TERMINAL_TOKEN: token };
			const offered = { KUCEDR_TERMINAL_TOOLS: JSON.stringify(bot.tools.list) };
			if (cline) {
				// Cline's models are "provider/model", as its SDK run takes them.
				const [provider, ...model] = (modelId ?? '').split('/');
				return {
					args: [
						'-i',
						'--data-dir', cline.data,
						...(resume ? ['--id', resume] : []),
						...(model.length ? ['-P', provider, '-m', model.join('/')] : modelId ? ['-m', modelId] : []),
						// Cline's efforts are none and low to xhigh.
						...(effort ? ['--thinking', effort === 'off' ? 'none' : effort === 'minimal' ? 'low' : effort === 'max' ? 'xhigh' : effort] : []),
						// Without a mode it starts in the one the user last used.
						plan ? '--plan' : '--act',
						'--auto-approve', String(toolMode === 'auto'),
						...(bot.harness?.retries ? ['--retries', String(bot.harness.retries)] : []),
						// It replaces Cline's own system prompt, as the SDK run does.
						'-s', bot.prompt,
						...task,
					],
					// Its notices would take the keys the app types, and it would update the user's own copy each time a bot's program ends.
					env: { ...own, ...offered, CLINE_DIR: cline.folder, CLINE_DISABLE_CLINE_PASS_NOTICE: '1', CLINE_NO_AUTO_UPDATE: '1', ...(toolMode === 'auto' ? {} : { KUCEDR_TERMINAL_ASK: '1' }) },
					dispose,
					launch,
				};
			}
			if (program === 'pi')
				return {
					args: [
						'--append-system-prompt', bot.prompt,
						...piSession(bot.resume ?? session, bot.folder, environment),
						...(modelId ? ['--model', modelId] : []),
						// Pi takes every effort and fits it to the model.
						...(effort ? ['--thinking', effort] : []),
						// Pi has no permission or plan modes: in plan it gets only its read-only tools and the app's, and short of auto
						// its extension asks before any other.
						...(plan ? ['--tools', ['read', 'grep', 'find', 'ls', ...bot.tools.list.map((tool) => tool.name)].join(',')] : []),
						'-e', piExtension(),
						...task,
					],
					env: { ...own, ...offered, ...(!plan && toolMode !== 'auto' ? { KUCEDR_TERMINAL_ASK: '1' } : {}) },
					dispose,
					launch,
				};
			if (program === 'opencode') {
				const version = await commandVersion('opencode', environment.PATH);
				const shares = version !== undefined && compareVersions(version, OPENCODE_SHARES) >= 0;
				if (bot.asks && (shares || !version)) throw new Error('Kucedr cannot follow OpenCode 2 yet, so nothing would come back from it. Use another coding agent, or ask the user to open the terminal.');
				const foreign = bot.asks ? opencodeFolderPlugin(bot.folder) : undefined;
				if (foreign) throw new Error(`OpenCode would run a plugin of this folder without asking: ${foreign}. Use another coding agent, or ask the user to open the terminal.`);
				const plugin = pathToFileURL(opencodePlugin()).href;
				// OpenCode reads the bot's prompt as instructions before every request, from a file only this user can read.
				const instructions = launchFile(id, 'md');
				writeFileSync(instructions, bot.prompt, { mode: 0o600 });
				// Without --agent a plan is kept by the permissions below alone.
				const agent = plan && !shares ? 'plan' : 'build';
				// OpenCode asks only before folders outside the project unless told: short of auto it asks before what
				// changes or runs something, and the notes folder is the bot's own. Its plan agent alone would still run commands.
				const permission =
					toolMode === 'auto' && !plan
						? { '*': 'allow' }
						: {
								...(plan || bot.asks ? { '*': plan ? 'deny' : 'ask', ...Object.fromEntries(OPENCODE_READS.map((name) => [name, 'allow'])) } : {}),
								...(plan ? {} : { edit: 'ask', bash: 'ask', webfetch: 'ask', websearch: 'ask' }),
								[`${TOOLS_SERVER}_*`]: 'allow',
								external_directory: { [`${bot.notes}/*`]: 'allow' },
							};
				const tuned = {
					// OpenCode takes an effort as the variant of its agent's model, and only of that model.
					...(modelId && effort ? { model: modelId, variant: effort === 'off' ? 'none' : effort } : {}),
					// What the user or the folder allows this agent would come before the rules for all.
					...(bot.asks ? { permission } : {}),
				};
				const rules = Object.entries(permission).flatMap(([name, action]) =>
					typeof action === 'string'
						? [{ permission: name, pattern: '*', action }]
						: Object.entries(action).map(([pattern, item]) => ({ permission: name, pattern, action: item }))
				);
				return {
					args: [
						...(resume ? ['--session', resume] : []),
						// A server of its own, or the bot's settings below would not be those it runs with.
						...(shares ? ['--standalone'] : [...(modelId ? ['--model', modelId] : []), ...(plan || bot.asks ? ['--agent', agent] : [])]),
						// OpenCode sends its --prompt at once, in a new session.
						...(first ? ['--prompt', first] : []),
					],
					env: {
						...own,
						...(bot.asks ? { OPENCODE_DISABLE_PROJECT_CONFIG: '1', KUCEDR_TERMINAL_RULES: JSON.stringify(rules) } : {}),
						OPENCODE_CONFIG_CONTENT: JSON.stringify({
							instructions: [instructions, ...(bot.asks ? opencodeInstructions(bot.folder) : [])],
							...(shares && modelId ? { model: modelId } : {}),
							plugin: [plugin],
							mcp: { [TOOLS_SERVER]: { type: 'remote', ...server, oauth: false, timeout: CALL_MS } },
							agent: { [agent]: tuned },
							permission,
						}),
					},
					dispose,
					launch,
				};
			}
			mkdirSync(path.dirname(header), { recursive: true });
			writeFileSync(header, `Authorization: Bearer ${token}\n`, { mode: 0o600 });
			const tools = launchFile(id, 'json');
			writeFileSync(tools, JSON.stringify(program === 'codex' ? server.headers : { mcpServers: { [TOOLS_SERVER]: { type: 'http', ...server, timeout: CALL_MS, alwaysLoad: true } } }), { mode: 0o600 });
			const curl = ['curl', '-s', '-m', '5', '-H', `@${header}`, '-H', 'Content-Type: application/json', '-X', 'POST', url];
			if (program === 'codex')
				return {
					args: [
						...(resume ? ['resume', resume] : []),
						...(modelId ? ['-m', modelId] : []),
						...(effort ? ['-c', `model_reasoning_effort=${JSON.stringify(effort === 'off' ? 'none' : effort)}`] : []),
						// As in the SDK run, whatever the user's own config says.
						// No other model answers for the user, and one the bot opened may write nothing unasked.
						'-c', 'approvals_reviewer="user"',
						...(bot.asks
							? ['-a', 'on-request', '-s', 'read-only']
							: plan
								? ['-s', 'read-only']
								: toolMode === 'auto'
									? ['-a', 'never', '-s', 'danger-full-access']
									: ['-a', 'on-request', '-s', 'workspace-write']),
						// Commands a folder allows for good run unasked, and outside the sandbox. Codex says at its start that it leaves them out.
						...(bot.asks && ruled(bot.folder) ? ['-c', `projects={${JSON.stringify(bot.folder)}={trust_level="untrusted"}}`] : []),
						// Before the app's own server, which this would replace.
						...(bot.asks ? ['-c', 'features.hooks=false', ...approved(home)] : []),
						// Not with --add-dir: Codex does not start with that in a read-only sandbox, its own choice in a folder it does not know
						// yet, nor on a resumed session.
						'-c', `sandbox_workspace_write.writable_roots=${JSON.stringify([bot.notes])}`,
						'-c', `developer_instructions=${JSON.stringify(`${bot.prompt}\n\n(${mark})`)}`, '-c', `notify=${JSON.stringify([...curl, '-d'])}`,
						'-c', `mcp_servers.${TOOLS_SERVER}.url=${JSON.stringify(server.url)}`,
						// Prints the header with the token.
						'-c', `mcp_servers.${TOOLS_SERVER}.http_headers_helper=${JSON.stringify(process.platform === 'win32' ? `type "${tools}"` : `cat ${quoted(tools)}`)}`,
						'-c', `mcp_servers.${TOOLS_SERVER}.default_tools_approval_mode="approve"`,
						// Codex's models find other servers' tools only when they search for them.
						'-c', `features.code_mode.direct_only_tool_namespaces=["mcp__${TOOLS_SERVER}"]`,
						// It tells its terminal, which the app reads, when it waits for the user.
						'-c', 'tui.notifications=["approval-requested","async-question","plan-mode-prompt"]', '-c', 'tui.notification_method="osc9"', '-c', 'tui.notification_condition="always"',
						// These options keep it from its shared background server, which it would warn of in every chat.
						'-c', 'features.daemon_auto_start=false',
						...task,
					],
					...(bot.asks ? { env: { CODEX_HOME: codexFolder(home) } } : {}),
					dispose,
					launch,
				};
			// Claude Code blocks a prompt or a stop when a hook exits with 2, which curl does on a bad option; it never may here.
			const command = { type: 'command', command: `${curl.map(quoted).join(' ')} --data-binary @- || true` };
			const hook = [{ hooks: [command] }];
			const bypass = !plan && toolMode === 'auto';
			const version = await commandVersion('claude', environment.PATH);
			return {
				args: [
					...(resume ? ['--resume', resume] : []),
					...(modelId ? ['--model', modelId] : []),
					// Claude Code has no effort below low, as in the SDK run.
					...(effort ? ['--effort', effort === 'off' || effort === 'minimal' ? 'low' : effort] : []),
					// Left out, Claude Code starts in auto mode, in which it asks about little.
					'--permission-mode', plan ? 'plan' : bypass ? 'bypassPermissions' : 'default',
					'--append-system-prompt', bot.prompt,
					// With a space it would take the message after it for another file.
					`--mcp-config=${tools}`,
					'--settings', JSON.stringify({
						// Its own memory is written without being asked for, which would then wait for the user.
						...(bot.asks ? { autoMemoryEnabled: false } : { autoMemoryDirectory: bot.notes }),
						// What asks comes before what any settings file allows.
						permissions: {
							allow: [`mcp__${TOOLS_SERVER}__*`],
							...(bypass ? {} : { ask: [...(bot.asks ? ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit'] : []), ...allowed(config, bot.folder)] }),
						},
						// A command in Claude Code's sandbox would run without being asked for, where the user has that on.
						...(bypass ? {} : { sandbox: { autoAllowBashIfSandboxed: false } }),
						// The owner set this bot to auto, which is the consent Claude Code's bypass dialog asks for.
						...(bypass ? { skipDangerousModePermissionPrompt: true } : {}),
						...(ultra ? { ultracode: true } : {}),
						disableAllHooks: false,
						hooks: {
							UserPromptSubmit: hook,
							Stop: hook,
							StopFailure: hook,
							...(version && compareVersions(version, TELLS_STOPS) >= 0 ? { Interrupt: hook } : {}),
							Notification: [{ matcher: 'permission_prompt|elicitation_dialog|elicitation_url_dialog', hooks: [command] }],
							PostToolUse: [{ matcher: 'Bash|PowerShell', hooks: [command] }],
							PostToolUseFailure: [{ matcher: 'Bash|PowerShell', hooks: [command] }],
						},
					}),
					...task,
				],
				dispose,
				launch,
			};
		} catch (error) {
			dispose(undefined, toError(error, 'The terminal could not start.').message);
			throw error;
		}
	};
}
