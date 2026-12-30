import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { realPath } from '../../shared/real_path';
import {
	createOpencodeClient,
	type Config,
	type Event,
	type OpencodeClient,
	type Part,
	type PermissionRule,
	type PermissionRuleset,
	type QuestionInfo,
	type ToolPart,
} from '@opencode-ai/sdk/v2';
import { CODING_THINKING_LEVELS, type CodingThinkingLevel } from '../../../shared/coding_types';
import { TOOLS_SERVER } from '../../../shared/hook';
import type { AgentModule, HostIO, HostRun, SdkAdapter } from '../host/protocol';
import { mountSkills } from '../skills/mount';
import { checkOpencode } from '../opencode';
import { EXCLUDED, excluded } from './excluded';
import { hidden } from './hidden';
import { installed } from './installed';
import { EFFORTS, nearest } from './nearest';
import { opencodeData } from '../../shared/opencode_data';
import { opencodeInstructions } from '../../shared/opencode_instructions';
import { opencodeFolderPlugin } from '../../shared/opencode_plugin';
import { OPENCODE_READS } from '../../shared/opencode_reads';
import { phrase } from '../../phrase';

// What OpenCode's question gets when nobody can answer it.
const UNANSWERED = 'Nobody can answer while you work. Do what you can without the answer, then end your reply with these questions.';

// The installed opencode, served headless on a free local port for one call or turn, behind a password only this process
// knows. It runs with the user's own sign-ins, settings and sessions, which the opencode command shares. A folder's
// opencode.json and .opencode are not read: their plugins and tools are code that would run before Kucedr could ask, and
// their permissions would let tools past it; the plugins still run from OpenCode 1.19 on, so a run that asks does not start
// where there are some. The SDK's own server start is not used, since nothing there ties the server to
// this process: here a shell holds it and ends it once this process closes the shell's input, as it does when it ends,
// however it went. The shell gives its own output away, so the server's output ends with the server.
// ponytail: on Windows a worker that crashes leaves its server running; a job object would tie them.
const start = (cwd: string, config: Config = {}, signal?: AbortSignal): Promise<{ client: OpencodeClient; close: () => void }> => {
	const executable = installed('opencode');
	const password = randomBytes(24).toString('hex');
	const args = ['serve', '--hostname=127.0.0.1', '--port=0'];
	const options = {
		env: { ...process.env, OPENCODE_SERVER_PASSWORD: password, OPENCODE_DISABLE_PROJECT_CONFIG: '1', OPENCODE_CONFIG_CONTENT: JSON.stringify(config) },
		windowsHide: true,
	};
	const server =
		process.platform === 'win32'
			? spawn(executable, args, options)
			: spawn('/bin/sh', ['-c', '"$0" "$@" & exec >/dev/null 2>&1; read _; kill $!', executable, ...args], options);
	server.stdin.on('error', () => undefined);
	const close = (): void => {
		server.stdin.end();
		if (process.platform === 'win32') server.kill();
	};
	signal?.addEventListener('abort', close, { once: true });
	return new Promise((resolve, reject) => {
		let output = '';
		const timer = setTimeout(() => {
			close();
			reject(new Error(phrase('openCodeSlow')));
		}, 30_000);
		const read = (data: Buffer): void => {
			output = (output + data.toString()).slice(-4000);
			const url = /listening on (https?:\/\/\S+)/.exec(output)?.[1];
			if (!url) return;
			clearTimeout(timer);
			const authorization = `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}`;
			resolve({
				client: createOpencodeClient({ baseUrl: url, directory: cwd, headers: { Authorization: authorization }, throwOnError: true }),
				close,
			});
		};
		server.stdout.on('data', read);
		server.stderr.on('data', read);
		server.stdout.on('close', () => {
			clearTimeout(timer);
			reject(new Error(`${phrase('openCodeStopped')} ${output.trim()}`.trim()));
		});
		server.on('error', (error) => {
			clearTimeout(timer);
			reject(error);
		});
	});
};

// Servers that start at the same moment, as when several bots go on at the app's start, can find OpenCode's database locked or
// still being made by one another and stop; such a one is started again.
const serve = async (cwd: string, config?: Config, signal?: AbortSignal, tries = 5): ReturnType<typeof start> => {
	await checkOpencode();
	try {
		return await start(cwd, config, signal);
	} catch (error) {
		if (!tries || signal?.aborted || !/database is locked|Failed query/.test(String(error))) throw error;
		await new Promise((resolve) => setTimeout(resolve, 300));
		return serve(cwd, config, signal, tries - 1);
	}
};

// The providers OpenCode keeps a sign-in for, in the auth.json the opencode command shares.
const stored = async (): Promise<string[]> => {
	const text = await readFile(path.join(opencodeData(), 'auth.json'), 'utf8').catch(() => '{}');
	return Object.keys(JSON.parse(text) as Record<string, unknown>);
};

const ask = async (io: HostIO, question: string, options?: readonly string[], provider?: string): Promise<string> => {
	const response = await io.ask({
		toolName: 'login',
		input: question,
		kind: 'input',
		questions: [{ id: 'answer', question, ...(options ? { options } : provider ? { secret: true, provider } : {}) }],
	});
	const answer = response.answers?.answer;
	if (!response.approved || !answer) throw new Error(phrase('agentSignInCancelled'));
	return answer;
};

// Signs in to one of OpenCode's providers with its OAuth or an API key, next to the ones already signed in. OpenCode keeps
// each in its own auth.json, which the opencode command uses too.
const login: AgentModule['login'] = async (home, _apiKey, io) => {
	const { client, close } = await serve(home, {}, io.signal);
	try {
		const [{ data: listed }, { data: methods }] = await Promise.all([
			client.provider.list(undefined, { throwOnError: true }),
			client.provider.auth(undefined, { throwOnError: true }),
		]);
		const providers = [...listed.all].sort((left, right) => left.name.localeCompare(right.name));
		const name = await ask(io, phrase('agentChooseProvider', { name: 'OpenCode' }), providers.map((provider) => provider.name));
		const provider = providers.find((item) => item.name === name);
		if (!provider) throw new Error(phrase('agentNoProvider', { agent: 'OpenCode', name }));
		const choices = methods[provider.id] ?? [{ type: 'api' as const, label: phrase('agentKey') }];
		const label = choices.length > 1 ? await ask(io, phrase('agentSignInWith', { name: provider.name }), choices.map((method) => method.label)) : '';
		const index = Math.max(0, choices.findIndex((method) => method.label === label));
		const method = choices[index];
		const inputs: Record<string, string> = {};
		for (const prompt of method.prompts ?? []) {
			if (prompt.when && (inputs[prompt.when.key] === prompt.when.value) !== (prompt.when.op === 'eq')) continue;
			const options = prompt.type === 'select' ? prompt.options : undefined;
			const answer = await ask(io, prompt.message, options?.map((option) => option.label));
			inputs[prompt.key] = options?.find((option) => option.label === answer)?.value ?? answer;
		}
		const extra = Object.keys(inputs).length ? inputs : undefined;
		if (method.type === 'api') {
			const key = await ask(io, phrase('agentPasteKey', { name: provider.name }), undefined, provider.id);
			await client.auth.set({ providerID: provider.id, auth: { type: 'api', key, ...(extra ? { metadata: extra } : {}) } });
			return { configured: true, type: 'api_key', source: provider.id };
		}
		const { data: started } = await client.provider.oauth.authorize(
			{ providerID: provider.id, method: index, ...(extra ? { inputs: extra } : {}) },
			{ throwOnError: true }
		);
		if (!started) throw new Error(phrase('openCodeNoSignIn', { name: provider.name, method: method.label }));
		io.auth({ type: 'auth-url', url: started.url, ...(started.instructions ? { instructions: started.instructions } : {}) });
		const code = started.method === 'code' ? await ask(io, started.instructions || phrase('openCodePasteCode')) : '';
		// Without a code to paste, OpenCode answers once the browser has signed in, or the sign-in was cancelled.
		await client.provider.oauth.callback({ providerID: provider.id, method: index, ...(code ? { code } : {}) }).catch((error: unknown) => {
			throw io.signal.aborted ? new Error(phrase('agentSignInCancelled')) : error;
		});
		return { configured: true, type: 'oauth', source: provider.id };
	} finally {
		close();
	}
};

// Signs out of one provider, or of every provider OpenCode keeps a sign-in for.
const logout: AgentModule['logout'] = async (home, account) => {
	const { client, close } = await serve(home);
	try {
		for (const id of account ? [account] : await stored()) await client.auth.remove({ providerID: id });
	} finally {
		close();
	}
};

// Models of every provider OpenCode can use, its free ones among them, as "provider/model"; its sign-ins are the accounts.
const catalog: AgentModule['catalog'] = async (home) => {
	const { client, close } = await serve(home);
	try {
		const { data } = await client.provider.list(undefined, { throwOnError: true });
		const usable = data.all.filter((provider) => data.connected.includes(provider.id));
		return {
			...(usable.length ? { account: 'oauth' as const } : {}),
			accounts: (await stored()).map((id) => ({ id, name: data.all.find((provider) => provider.id === id)?.name ?? id })),
			models: usable.flatMap((provider) =>
				Object.values(provider.models)
					.filter((model) => model.status !== 'deprecated')
					.map((model) => {
						// A model's variants are its efforts; none is off.
						const levels = Object.keys(model.variants ?? {})
							.map((variant) => (variant === 'none' ? 'off' : variant))
							.filter((level): level is CodingThinkingLevel => (CODING_THINKING_LEVELS as readonly string[]).includes(level));
						return {
							id: `${provider.id}/${model.id}`,
							name: `${provider.name} · ${model.name}`,
							reasoning: model.capabilities.reasoning,
							contextWindow: model.limit.context,
							...(levels.length ? { thinkingLevels: levels } : {}),
						};
					})
			),
		};
	} finally {
		close();
	}
};

const deleteSession: AgentModule['deleteSession'] = async (home, id) => {
	const { client, close } = await serve(home);
	try {
		await client.session.delete({ sessionID: id });
	} finally {
		close();
	}
};

// The session's rules, after OpenCode's own and the user's, so they decide: read-only and plan sessions keep only the tools
// that read, full access asks for nothing, and otherwise every other tool asks Kucedr.
// Kucedr's keys and sign-ins stay closed to every tool that reads, and the folders the workspace excludes to those that change
// files too, last so they win.
// ponytail: OpenCode names an edit from the folder it takes as the project, here tried as the session's and as the root; with a
// project above the session's folder only a session that asks is held, by the whole path in its request.
const rules = (run: HostRun): PermissionRuleset => {
	const deny = (permissions: string[], folders: readonly string[]): PermissionRuleset =>
		permissions.flatMap((permission) =>
			folders.flatMap((folder) => [folder, `${folder}/*`].map((pattern) => ({ permission, pattern, action: 'deny' as const })))
		);
	const closed = [
		...deny(['read', 'list'], run.hidden),
		...deny(
			['read', 'list', 'edit'],
			(run.excluded ?? []).flatMap((folder) => {
				const inside = path.relative(realPath(run.cwd), realPath(folder));
				const own = path.join(run.cwd, inside);
				return [folder, own, ...[folder, own].map((place) => place.replace(/^[\\/]+/, '')), inside];
			})
		),
	];
	if (run.fullAccess && !run.plan) return [{ permission: '*', pattern: '*', action: 'allow' }, ...closed];
	return [
		{ permission: '*', pattern: '*', action: run.readOnly || run.plan ? 'deny' : 'ask' },
		...[...OPENCODE_READS, ...(run.tools ? [`${TOOLS_SERVER}_*`] : [])].map((permission) => ({ permission, pattern: '*', action: 'allow' as const })),
		...closed,
	];
};

// The agents that could still use a tool unasked, told to ask: what the user's settings allow after their rule for all tools, or
// give to one agent, comes after Kucedr's rules, and a subagent's session takes over only what the main one's rules deny.
const asking = async (client: OpencodeClient, permission: Readonly<Record<string, PermissionRule['action']>>): Promise<NonNullable<Config['agent']>> => {
	const { data: agents } = await client.app.agents(undefined, { throwOnError: true });
	return Object.fromEntries(
		agents.flatMap(({ name, permission: own }) => {
			const all = own.findLastIndex((rule) => rule.permission === '*' && rule.pattern === '*');
			const later = own.slice(Math.max(all, 0));
			const free = later.filter(
				(rule, at) =>
					rule.action === 'allow' &&
					rule.permission !== 'external_directory' &&
					permission[rule.permission] !== 'allow' &&
					!later.slice(at + 1).some((next) => next.permission === rule.permission && next.pattern === '*')
			);
			const asks = Object.fromEntries(free.map((rule) => [rule.permission, 'ask' as const]));
			return free.length ? [[name, { permission: '*' in asks ? { ...permission, ...asks } : asks }]] : [];
		})
	);
};

// OpenCode works in the session's folder with the session's model and effort, keeps the session among the user's own and
// asks Kucedr before any tool that changes or runs something. A correction goes in as one more message, which OpenCode takes
// at its next step.
const runOpencode: SdkAdapter = async (run, io) => {
	const plugin = run.fullAccess && !run.plan ? undefined : opencodeFolderPlugin(run.cwd);
	if (plugin) throw new Error(`OpenCode would run a plugin of the folder it works in without asking: ${plugin}. Move it out of the folder, or set the bot to Allow edits and commands, without Plan.`);
	// OpenCode finds Kucedr's skills in their folder under its home.
	const skills = await mountSkills('opencode', run.home, run.skills ?? []);
	const permission = rules(run);
	const settings = {
		instructions: opencodeInstructions(run.cwd).filter((file) => !hidden(run, file)),
		skills: { paths: [skills] },
		// A subagent's session takes over only what the session's rules deny, so every agent gets what they allow and ask too.
		permission: Object.fromEntries(permission.filter((rule) => rule.pattern === '*').map((rule) => [rule.permission, rule.action])),
	};
	let server = await serve(run.cwd, settings);
	if (!run.fullAccess && !run.plan && !run.readOnly) {
		const agent = await asking(server.client, settings.permission).catch((error: unknown) => {
			server.close();
			throw error;
		});
		if (Object.keys(agent).length) {
			server.close();
			server = await serve(run.cwd, { ...settings, agent });
		}
	}
	const { client, close } = server;
	const cancelled = (): Error => new Error(phrase('harnessCancelled', { name: 'OpenCode' }));
	let finish!: () => void;
	let fail!: (error: Error) => void;
	// Once the run ends it takes no more corrections; the chat agent's next one starts a new turn.
	let closed = false;
	const done = new Promise<void>((resolve, reject) => {
		finish = () => {
			closed = true;
			resolve();
		};
		fail = (error) => {
			closed = true;
			reject(error);
		};
	});
	void done.catch(() => undefined);
	const events = new AbortController();
	let abort = (): void => undefined;
	try {
		if (run.tools) {
			const { url, token } = run.tools;
			// Not in the config, which the commands OpenCode runs find in their environment, the token with it.
			await client.mcp.add({
				name: TOOLS_SERVER,
				config: { type: 'remote', url, headers: { Authorization: `Bearer ${token}` }, oauth: false, timeout: 600_000 },
			});
		}
		const { data: session } = run.sessionId
			? await client.session.update({ sessionID: run.sessionId, permission }, { throwOnError: true })
			: await client.session.create({ permission }, { throwOnError: true });
		io.saveSession(session.id);
		const { data: listed } = run.modelId || run.defaultModel ? await client.provider.list(undefined, { throwOnError: true }) : { data: undefined };
		const { data: config } = run.defaultModel ? await client.config.get(undefined, { throwOnError: true }) : { data: undefined };
		const first = listed?.connected.find((id) => listed.default[id]);
		const named = run.modelId ?? config?.model ?? (run.defaultModel && first ? `${first}/${listed?.default[first]}` : '');
		const [providerID, ...rest] = named.split('/');
		const model = rest.length ? { providerID, modelID: rest.join('/') } : undefined;
		const variants = Object.keys(listed?.all.find((provider) => provider.id === providerID)?.models[rest.join('/')]?.variants ?? {});
		const supported = variants.filter((variant) => EFFORTS.includes(variant));
		const variant = supported.length ? nearest(run.thinking === 'off' ? 'none' : run.thinking, supported) : undefined;

		// The session's sessions: subagents work in sessions of their own, whose permissions and questions come here too.
		const family = new Set([session.id]);
		// The session's assistant messages, the user's messages of this run and the ones an assistant message answers: a
		// correction OpenCode took as it stopped sets it working again.
		const replies = new Set<string>();
		const asked = new Set<string>();
		const answered = new Set<string>();
		const since = Date.now();
		const kinds = new Map<string, Part['type']>();
		const streamed = new Set<string>();
		// The tool calls started, with how much of a command's output has gone out.
		const tools = new Map<string, number>();
		let output = '';
		let spoke = false;
		let gap = false;
		let sending = 0;
		let spent = '';
		const waited = new Map<string, number>();
		let tooLong = '';
		let grace: NodeJS.Timeout | undefined;
		const say = (delta: string): void => {
			if (gap) io.emit({ type: 'text-delta', delta: '\n\n' });
			gap = false;
			spoke = true;
			output += delta;
			io.emit({ type: 'text-delta', delta });
		};
		const send = async (parts: Parameters<OpencodeClient['session']['promptAsync']>[0]['parts']): Promise<void> => {
			sending++;
			try {
				await client.session.promptAsync({
					sessionID: session.id,
					parts,
					...(model ? { model } : {}),
					...(variant ? { variant } : {}),
					...(run.plan ? { agent: 'plan' } : {}),
					...(run.system ? { system: run.system } : {}),
				});
			} finally {
				sending--;
			}
		};
		const tool = (part: ToolPart): void => {
			const { callID, tool: name, state } = part;
			if (state.status === 'pending') return;
			const metadata = (state.metadata ?? {}) as Record<string, unknown>;
			if (!tools.has(callID)) {
				tools.set(callID, 0);
				if (name === 'bash') io.emit({ type: 'command-start', commandId: callID, command: String(state.input.command ?? '') });
				else io.emit({ type: 'tool-start', toolCallId: callID, toolName: name });
			}
			if (name === 'bash') {
				// The command's output so far, as OpenCode shows it while the command runs.
				const shown = String(metadata.output ?? (state.status === 'completed' ? state.output : ''));
				const sent = tools.get(callID) ?? 0;
				if (shown.length > sent) io.emit({ type: 'command-output', commandId: callID, delta: shown.slice(sent) });
				tools.set(callID, Math.max(sent, shown.length));
			}
			if (state.status === 'running') return;
			const failed = state.status === 'error';
			if (name === 'bash')
				return io.emit({
					type: 'command-end',
					commandId: callID,
					...(typeof metadata.exit === 'number' ? { exitCode: metadata.exit } : failed ? { exitCode: 1 } : {}),
					cancelled: io.signal.aborted,
					truncated: metadata.truncated === true,
				});
			const files =
				name === 'apply_patch'
					? ((metadata.files ?? []) as { filePath: string; movePath?: string }[]).map((file) => file.movePath ?? file.filePath)
					: (name === 'edit' || name === 'write') && typeof state.input.filePath === 'string'
						? [path.resolve(run.cwd, state.input.filePath)]
						: [];
			io.emit({ type: 'tool-end', toolCallId: callID, toolName: name, isError: failed, ...(!failed && files.length ? { paths: files } : {}) });
		};
		const permit = async (request: { id: string; permission: string; patterns: string[]; metadata: Record<string, unknown> }): Promise<void> => {
			if (['read', 'list', 'edit', 'external_directory'].includes(request.permission) && excluded(run, { path: [request.metadata.filepath, ...request.patterns] }))
				return void (await client.permission.reply({ requestID: request.id, reply: 'reject', message: EXCLUDED }));
			const what = request.patterns.join(', ') || request.permission;
			// The patterns of a command are only its parts, without a cd, a loop, a redirect or what joins them.
			const approved = !run.readOnly && (await io.approve(request.permission, request.permission === 'bash' ? { command: request.metadata.command ?? what } : { path: what }));
			// A refusal with a reason lets OpenCode go on without the tool; without one it would stop the turn.
			await client.permission.reply({ requestID: request.id, ...(approved ? { reply: 'once' } : { reply: 'reject', message: 'The user declined this.' }) });
		};
		// A question is answered only when the session's chat has the user in it; otherwise OpenCode is told to go on without.
		const question = async (request: { id: string; questions: QuestionInfo[] }): Promise<void> => {
			const { approved, answers } = await io.ask({
				toolName: 'question',
				input: request.questions,
				kind: 'input',
				questions: request.questions.map((item, index) => ({
					id: String(index),
					question: item.question,
					...(item.options.length ? { options: item.options.map((option) => option.label) } : {}),
				})),
			});
			await client.question.reply({
				requestID: request.id,
				answers: request.questions.map((_, index) => [approved ? (answers?.[String(index)] ?? '') : UNANSWERED]),
			});
		};
		let connected!: () => void;
		const ready = new Promise<void>((resolve) => (connected = resolve));
		const handle = (event: Event): void => {
			if (event.type === 'server.connected') return connected();
			if ((event.type === 'session.created' || event.type === 'session.updated') && event.properties.info.parentID && family.has(event.properties.info.parentID))
				family.add(event.properties.info.id);
			else if (event.type === 'permission.asked' && family.has(event.properties.sessionID))
				void permit(event.properties).catch(() => undefined);
			else if (event.type === 'question.asked' && family.has(event.properties.sessionID))
				void question(event.properties).catch(() => undefined);
			else if (event.type === 'message.updated' && event.properties.sessionID === session.id) {
				const { info } = event.properties;
				if (info.role === 'user') {
					if (info.time.created >= since) asked.add(info.id);
					return;
				}
				answered.add(info.parentID);
				if (info.summary || replies.has(info.id)) return;
				// Each assistant message starts a new paragraph of the session's text; the reply is the last one's.
				replies.add(info.id);
				tooLong = '';
				gap = spoke;
				output = '';
			} else if (event.type === 'message.part.updated' && replies.has(event.properties.part.messageID)) {
				const { part } = event.properties;
				kinds.set(part.id, part.type);
				if (part.type === 'tool') tool(part);
				// Text that came whole, with no deltas.
				else if (part.type === 'text' && part.time?.end && !part.synthetic && !streamed.has(part.id) && part.text) {
					streamed.add(part.id);
					say(part.text);
				}
			} else if (event.type === 'message.part.delta' && event.properties.sessionID === session.id && event.properties.field === 'text') {
				const { partID, delta } = event.properties;
				if (kinds.get(partID) === 'reasoning') io.emit({ type: 'thinking-delta', delta });
				else if (kinds.get(partID) === 'text') {
					streamed.add(partID);
					say(delta);
				}
			} else if (event.type === 'session.updated' && event.properties.sessionID === session.id && event.properties.info.tokens) {
				// The session's running totals, told once they change; the cost is OpenCode's own figure from its price list.
				const { tokens, cost } = event.properties.info;
				const usage = {
					type: 'usage' as const,
					inputTokens: tokens.input + tokens.cache.read + tokens.cache.write,
					outputTokens: tokens.output + tokens.reasoning,
					cachedTokens: tokens.cache.read,
					...(cost ? { cost } : {}),
				};
				if (usage.inputTokens + usage.outputTokens === 0 || JSON.stringify(usage) === spent) return;
				spent = JSON.stringify(usage);
				io.emit(usage);
			} else if (event.type === 'session.status' && family.has(event.properties.sessionID)) {
				const { sessionID, status } = event.properties;
				if (status.type === 'busy' && sessionID === session.id) clearTimeout(grace);
				else if (status.type === 'retry') {
					const limited = (status.attempt === 1 ? 0 : (waited.get(sessionID) ?? 0)) + status.next - Date.now();
					waited.set(sessionID, limited);
					if (status.action || limited > 300_000) fail(new Error(status.action?.message ?? status.message));
					else if (status.attempt === 1) io.emit({ type: 'text-delta', delta: `${status.message} OpenCode tries again.\n\n` });
				}
			} else if (event.type === 'session.idle' && event.properties.sessionID === session.id) {
				clearTimeout(grace);
				if (io.signal.aborted) return fail(cancelled());
				if (tooLong) return fail(new Error(tooLong));
				// A correction still on its way, or one OpenCode took just as it stopped, sets it working again within moments.
				if (sending || [...asked].some((id) => !answered.has(id))) grace = setTimeout(finish, 2000);
				else finish();
			} else if (event.type === 'session.error' && event.properties.sessionID === session.id && event.properties.error) {
				const { error } = event.properties;
				const message = (error.data as { message?: unknown }).message;
				const said = typeof message === 'string' && message ? message : error.name;
				if (error.name === 'ContextOverflowError' && !io.signal.aborted) tooLong = said;
				else fail(io.signal.aborted || error.name === 'MessageAbortedError' ? cancelled() : new Error(said));
			}
		};
		const { stream } = await client.event.subscribe(undefined, { signal: events.signal, sseMaxRetryAttempts: 1 });
		void (async () => {
			for await (const event of stream) handle(event as Event);
			fail(io.signal.aborted ? cancelled() : new Error(phrase('openCodeStopped')));
		})().catch((error: unknown) => fail(error instanceof Error ? error : new Error(String(error))));
		await Promise.race([ready, done]);
		abort = () => {
			void client.session.abort({ sessionID: session.id }).catch(() => undefined);
			setTimeout(() => fail(cancelled()), 2000).unref();
		};
		io.signal.addEventListener('abort', abort, { once: true });
		if (io.signal.aborted) throw cancelled();
		io.onSteer((text) => {
			if (closed) return false;
			clearTimeout(grace);
			void send([{ type: 'text', text }]).catch(() => undefined);
			return true;
		});
		// Images and PDFs go in as data URLs.
		await send([
			{ type: 'text', text: run.input },
			...(run.files ?? []).map((file) => ({
				type: 'file' as const,
				mime: file.mimeType,
				filename: file.name,
				url: `data:${file.mimeType};base64,${file.base64}`,
			})),
		]);
		await done;
		// OpenCode tells the session's totals as its next step starts, so those with the last step are read here.
		await client.session.get({ sessionID: session.id }, { throwOnError: true }).then(
			({ data: info }) => handle({ type: 'session.updated', properties: { sessionID: session.id, info } } as Event),
			() => undefined
		);
		return output;
	} finally {
		io.signal.removeEventListener('abort', abort);
		events.abort();
		// Commands the server started end with the turn; once the server exits they could not be found.
		await io.reap();
		close();
	}
};

export default { run: runOpencode, login, logout, catalog, deleteSession } satisfies AgentModule;
