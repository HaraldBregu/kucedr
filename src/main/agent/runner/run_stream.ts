import { promptMemory } from '../../memory/prompt';
import { runContextText } from '../session/session_add_run_context';
import { scrubRunContext } from '../session/session_scrub_run_context';
import type { MemoryService } from '../../../shared/memory_types';
import { getResolvedProvider } from '../../settings_store';
import { isAnonymous } from '../session/session_is_anonymous';
import { getModelId, getModelOptions, getProviderId, getRunBudget, getToolConfiguration } from '../agent_store';
import { getAgentProfileModel } from '../agent_profiles';
import {
	addAssistantMessage,
	addToolResults,
	addRunContext,
	addInternalMessage,
	isExhausted,
	recordTurn,
	tryAppendRun,
	toResult,
	type SessionState,
	persist,
	persistSystemPrompt,
} from '../session';
import { rememberSkill } from '../context';
import {
	buildProfileContext,
	buildRunContext,
	buildSystemPrompt,
	IDENTITY_FILE,
	SOUL_FILE,
	USER_FILE,
} from '../system';
import { userTexts } from './run_user_texts';
import { deliverFollowUps } from './run_follow_ups';
import { discoveredToolIds } from './run_discovered';
import { loadMcpTools, type SilentMcpServer } from '../tools/mcp/loader';
import { testMcpServer } from '../../mcp';
import { skillTool } from '../tools/skills/skill';
import { subagentTool } from '../tools/core/subagents';
import type {
	Config,
	McpDiscoveryDiagnostics,
	Message,
	RuntimeEvent,
	RuntimeInput,
	Tool,
	ToolCall,
} from '../types';
import { runModelTurn } from './run_model_turn';
import { autoCompact } from '../compaction/automatic';
import { projectHistory } from '../compaction/projection';
import { runToolCalls } from './run_tool_calls';
import { runMcpRecovery } from './run_mcp_recovery';
import { mcpAuthorizationStopped } from './mcp_authorization_stopped';
import { movedWorkspace } from './moved';
import { unbound } from './unbound';
import { filterProfileTools, filterTools } from './run_tools';
import { isAgentToolAllowedForProfile } from '../../../shared/agent_tools';
import { pinnedSkillIds } from './run_skill_ids';
import { createSkillRegistrySnapshot, inspectSkill } from '../skills';
import { OWN_SKILL_HARNESS, type SkillLoadResult } from '../../../shared/skills_types';
import type { KeyedLimiter } from '../limiter';
import type { KeyedMutex } from '../mutex';
import type { ExecSandbox } from '../sandbox';
import { builtinTools } from './run_builtin_tools';
import { knowledgeCard } from '../knowledge/rag/card';
import { warmRag } from '../knowledge/rag/warm';
import { projectMcpImages, projectPromptAttachments, resolvePromptInputCapabilities } from '../attachments';
import { createBackgroundBrowser } from '../tools/web/browser/background';
import { ChatRunBudget, RunBudgetStopped } from '../execution/chat_budget';
import { ExecutionBudget, ModelCallRefused } from '../execution/budget';
import { skipToolCalls } from './skip';
import { startsBackgroundRecorder } from './recorder';
import { createToolSearch, TOOL_SEARCH_ID, type ToolSearch } from './run_discovery';
import { MAX_TOOL_CALLS, MAX_TOOL_OUTPUT_BYTES } from './run_tool_limits';
import { memoryTool } from '../tools/memory/memory';
import { pluginTool } from '../tools/plugins/plugin';
import type { BotJobs } from '../tools/bots/delegate';
import { botTool } from '../tools/bots/bot';
import { callerTool } from '../tools/bots/caller';
import { setupTool } from '../tools/bots/setup';
import { switchWorkspaceTool } from '../tools/system/workspace';
import type { CodingSessions } from '../../coding/background';
import { digest } from '../../events/digest';
import { resolveMcpServerHint } from './run_mcp_hint';
import { resolveContextWindow } from '../../models/context';
import { requestedTaskTools } from './run_task_request';
import { isInternalMessage } from './run_internal';
import { isSkillMessage } from './run_skill_message';
import { withSkillContext } from './run_skill_context';
import { buildBotPrompt } from '../system/system_build_bot_prompt';
import { addToolsPrompt } from '../system/system_add_tools_prompt';
import { SERVERS_SECTION, serversPrompt } from '../system/servers';
import { requestTools } from './run_request_tools';
import { harness } from './harness';
import { metadata } from '../../models/adapters/llm/metadata';
import { LlmProviderAuthError } from '../../models/adapters/llm/llm_types';
import { botToolset } from '../../bots/tools/tools';
import { mainCall } from '../../../shared/main_call';

export interface StreamOptions {
	tools?: Tool[];
	memory?: MemoryService;
	coding?: CodingSessions;
	bots?: { jobs: BotJobs; chain: string[] };
	instructions?: string;
	streaming?: boolean;
	resources?: KeyedMutex;
	providerLimiter?: KeyedLimiter;
	subagentLimiter?: KeyedLimiter;
	alive?: () => void;
	budget?: ExecutionBudget;
	modelOptions?: Record<string, unknown>;
	sandbox?: ExecSandbox;
	progressiveDiscovery?: boolean;
	compactionFailed?: Set<string>;
}

const MAX_PAID_TOOL_CALLS = 3;
// With this few MCP tools all of them are loaded from the start, so the agent never has to search for one.
const MCP_PRELOAD_TOOLS = 10;
const PERSONAL_TOOL_IDS = new Set(['profile', 'memory']);
export async function* stream(
	config: Config,
	session: SessionState,
	input: RuntimeInput,
	signal: AbortSignal,
	options: StreamOptions = {}
): AsyncGenerator<RuntimeEvent> {
	let terminal = false;
	const browser = input.type === 'background' ? createBackgroundBrowser() : undefined;
	try {
		for await (const event of input.botHarness
			? harness(session, input, signal, options.coding, options.memory, options.bots?.jobs.permit)
			: loop(config, session, input, signal, options, browser?.tool)) {
			tryAppendRun(session, event);
			yield event;
			if (event.type === 'run_finished') terminal = true;
		}
	} catch (error) {
		if (error instanceof ModelCallRefused) {
			const content = 'Execution budget exhausted; the model was not called again.';
			session.finalText = content;
			const events: RuntimeEvent[] = [
				{ type: 'model_call_delta', delta: content },
				{ type: 'assistant_message', content, toolCalls: [] },
			];
			for (const event of events) {
				tryAppendRun(session, event);
				yield event;
			}
			addAssistantMessage(session, content, [], [], undefined, input.runId);
		}
		if (error instanceof RunBudgetStopped || error instanceof ModelCallRefused) {
			session.stopReason = 'budget_exhausted';
			const event = { type: 'run_finished', result: toResult(session, 'success') } as const;
			tryAppendRun(session, event);
			yield event;
			return;
		}
		const errorEvent = {
			type: 'run_error',
			message: error instanceof Error ? error.message : String(error),
			...(error instanceof LlmProviderAuthError && error.provider ? { keyProvider: error.provider } : {}),
		} as const;
		tryAppendRun(session, errorEvent);
		yield errorEvent;
		if (!terminal) {
			session.stopReason = signal.aborted
				? signal.reason instanceof DOMException && signal.reason.name === 'TimeoutError'
					? 'timeout'
					: 'cancelled'
				: 'error';
			const event = { type: 'run_finished', result: toResult(session, 'success') } as const;
			tryAppendRun(session, event);
			yield event;
		}
		if (!signal.aborted) throw error;
		return;
	} finally {
		await browser?.close();
	}
	if (!terminal) {
		session.stopReason = signal.aborted
			? signal.reason instanceof DOMException && signal.reason.name === 'TimeoutError'
				? 'timeout'
				: 'cancelled'
			: 'error';
		const event = { type: 'run_finished', result: toResult(session, 'success') } as const;
		tryAppendRun(session, event);
		yield event;
	}
}

async function* loop(
	config: Config,
	session: SessionState,
	input: RuntimeInput,
	signal: AbortSignal,
	options: StreamOptions,
	backgroundBrowser?: Tool
): AsyncGenerator<RuntimeEvent> {
	const selectedModel = getAgentProfileModel(input.toolProfile ?? 'chat', 'textToText');
	const provider = getResolvedProvider(input.providerId ?? selectedModel.providerId);
	const modelId = input.model ?? selectedModel.modelId;
	const storedModel =
		(input.toolProfile ?? 'chat') === 'chat'
			? { providerId: getProviderId(), modelId: getModelId(), options: getModelOptions() }
			: selectedModel;
	const modelOptions =
		options.modelOptions ??
		(storedModel.providerId === provider?.id && storedModel.modelId === modelId
			? structuredClone(storedModel.options)
			: {});
	const runId = input.runId ?? session.id;
	const budget =
		options.budget ??
		new ExecutionBudget({
			calls: MAX_TOOL_CALLS,
			paid: MAX_PAID_TOOL_CALLS,
			output: MAX_TOOL_OUTPUT_BYTES,
		});
	const chatBudget = session.category === 'main' && input.task === 'chat' &&
		input.type === 'default' && input.approvalWindowId !== undefined
		? new ChatRunBudget(getRunBudget(), runId, input.approvalWindowId)
		: undefined;
	const recordCall = (event: RuntimeEvent): void => {
		tryAppendRun(session, event);
		if (event.type === 'model_call_end')
			chatBudget?.record(
				event.usage?.context ? event.usage.context.inputTokens + event.usage.context.outputTokens : 0
			);
	};
	const toolProfile = input.toolProfile ?? 'chat';
	const ask = input.type !== 'background';
	const anonymous = session.category === 'main' && isAnonymous(session.sessionsPath, session.id);
	const bot = input.botPrompt !== undefined;
	const filterRuntimeTools = (candidates: Tool[]): Tool[] =>
		filterProfileTools(candidates, toolProfile, input.approvalWindowId !== undefined || (bot && !input.botRemote) || input.granted === true).filter((tool) =>
			isAgentToolAllowedForProfile(toolProfile, tool.policy ?? { kind: 'builtin', id: tool.id })
		);
	const toolIdEnabled = (id: string): boolean =>
		(input.toolsAllow === undefined || input.toolsAllow.includes(id)) &&
		!input.toolsDeny?.includes(id) &&
		getToolConfiguration(toolProfile, { kind: 'builtin', id }).permission !== 'deny' &&
		isAgentToolAllowedForProfile(toolProfile, { kind: 'builtin', id });
	const chatTexts = [input.message, ...userTexts(session.messages)];
	const pinnedSkills = options.tools ? [] : pinnedSkillIds(session.messages);
	const taskToolIds = [...new Set(chatTexts.flatMap(requestedTaskTools))];
	const mcpServerHints = (servers: Array<{ serverId: string; serverName: string }>): Set<string> =>
		new Set(chatTexts.flatMap((text) => servers.flatMap((server) => resolveMcpServerHint(text, [server]) ?? [])));
	let preloadedMcpServers = new Set<string>();
	const skillLoadingEnabled = toolIdEnabled('skill');
	const searchEnabled = toolIdEnabled(TOOL_SEARCH_ID);
	const fullSnapshot = skillLoadingEnabled
		? createSkillRegistrySnapshot(OWN_SKILL_HARNESS)
		: { skills: [], invalid: [], diagnostics: [] };
	const skillSnapshot = input.botSkills
		? { ...fullSnapshot, skills: fullSnapshot.skills.filter((skill) => input.botSkills!.includes(skill.name)) }
		: fullSnapshot;

	if (!provider || !modelId) {
		const providerId = input.providerId ?? selectedModel.providerId;
		throw new Error(
			providerId && modelId
				? `The model provider "${providerId}" is not installed or has no API key. Choose another model.`
				: 'Agent requires a configured provider and model.'
		);
	}
	const promptCapabilities =
		input.promptCapabilities ?? resolvePromptInputCapabilities(provider.id, modelId);

	if (!options.tools && !options.sandbox) throw new Error('Agent command sandbox is unavailable.');
	const contextMode = anonymous ? 'minimal' : input.contextMode;

	let tools: Tool[] = options.tools
		? [...options.tools]
		: builtinTools(options.sandbox!, { ask, history: session.runContext.fileHistory, trace: recordCall });
	if (backgroundBrowser)
		tools = tools.map((tool) => (tool.id === backgroundBrowser.id ? backgroundBrowser : tool));
	if (!options.tools) {
		if (session.category === 'main' && options.memory && !anonymous && !input.botRemote)
			tools.push(memoryTool(options.memory, session.id));
		if (session.category === 'main' && !bot) tools.push(pluginTool);
		if (session.category === 'main' && options.bots && toolIdEnabled('bot') && !input.botRemote)
			tools.push(botTool(options.bots.jobs, options.bots.chain, options.coding));
		if (session.category === 'main' && options.bots && options.bots.chain.length > 1)
			tools.push(callerTool(options.bots.jobs));
		if (input.channel) tools.push(switchWorkspaceTool(input.channel, session.id));
		// Only with the user in the chat: what a bot reads while it works alone must not be able to reschedule it.
		if (session.category === 'main' && bot && options.bots && input.approvalWindowId !== undefined)
			tools.push(setupTool(options.bots.chain.at(-1)!));
		// Another user's task runs no commands: the sandbox reads files outside the workspace, where its file tools are refused.
		if (input.botRemote) tools = tools.filter((tool) => tool.id !== 'bash' && tool.id !== 'process');
	}
	if (anonymous) tools = tools.filter((tool) => !PERSONAL_TOOL_IDS.has(tool.id));
	const filterEligibleTools = (candidates: Tool[]): Tool[] => {
		return filterRuntimeTools(
			filterTools(candidates, input.toolsAllow, input.toolsDeny)
		);
	};
	let search: ToolSearch | undefined;
	let baseToolIds = new Set<string>();
	const modelMetadata = metadata(provider.id, modelId);
	const deferTools =
		searchEnabled &&
		modelMetadata?.protocol === 'messages' &&
		modelMetadata.cache?.deferTools === true;
	const skillTokenLimit = skillLoadingEnabled
		? Math.floor(((await resolveContextWindow(provider, modelId)) ?? Infinity) / 4)
		: Infinity;
	const applyActivatedSkill = (skill: SkillLoadResult): void => {
		const tokens = Math.ceil(Buffer.byteLength(skill.instructions, 'utf8') / 3);
		if (tokens > skillTokenLimit)
			throw new Error(
				`Skill "${skill.name}" is about ${tokens} tokens, more than a quarter of this model's context window, so it was not loaded.`
			);
		rememberSkill(session.runContext, {
			id: skill.id,
			name: skill.name,
			canonicalRoot: skill.canonicalRoot,
			instructions: skill.instructions,
			hash: skill.hash,
			...(skill.version ? { version: skill.version } : {}),
			resources: skill.resources,
			warnings: skill.warnings,
			released: false,
		});
	};
	const releaseSkill = (name: string): string[] => {
		const done = session.runContext.loadedSkills.filter((skill) => !skill.released && (skill.name === name || skill.id === name));
		for (const skill of done) skill.released = true;
		return done.map((skill) => skill.id);
	};
	if (!options.tools && skillLoadingEnabled) {
		const activationTool = skillTool(skillSnapshot, applyActivatedSkill, releaseSkill);
		if (activationTool) tools.push(activationTool);
	}

	// A bot has only the MCP tools picked for it; a server that never listed its tools has none to pick.
	const loadMcp = async (): ReturnType<typeof loadMcpTools> => {
		const mcp = await loadMcpTools(signal);
		const own = input.botMcp;
		if (!own) return mcp;
		const picked = (tool: Tool): boolean =>
			tool.policy?.kind === 'mcp' &&
			(own.includes(tool.id) || own.includes(`mcp__${tool.policy.serverId}__${tool.policy.toolName}`));
		return {
			...mcp,
			tools: mcp.tools.filter(picked),
			entries: mcp.entries.filter((entry) => picked(entry.tool)),
			uncataloged: [],
			silent: (mcp.silent ?? []).filter(({ serverId }) => own.some((id) => id.startsWith(`mcp__${serverId}__`))),
		};
	};
	let closeMcp: (() => Promise<void>) | undefined;
	let mcpDiscovery: McpDiscoveryDiagnostics | undefined;
	let mcpEntries: import('./run_discovery').DiscoveredMcpTool[] = [];
	let uncatalogedMcp: Array<{ serverId: string; serverName: string }> = [];
	let silentMcp: SilentMcpServer[] = [];
	const mcpServersPrompt = (): string =>
		serversPrompt(
			filterTools([...(options.tools ?? mcpEntries.map((entry) => entry.tool))], input.toolsAllow, input.toolsDeny),
			new Set((search?.eligible() ?? tools).map((tool) => tool.id)),
			new Set((search?.active() ?? tools).map((tool) => tool.id)),
			new Map(mcpEntries.map((entry) => [entry.serverId, entry.serverName])),
			silentMcp
		);
	const reloadMcp = async (): Promise<void> => {
		await closeMcp?.();
		const mcp = await loadMcp();
		tools = [...tools.filter((tool) => tool.policy?.kind !== 'mcp'), ...mcp.tools];
		mcpEntries = mcp.entries;
		silentMcp = mcp.silent ?? [];
		closeMcp = mcp.close;
		mcpDiscovery = mcp.diagnostics;
		search?.replaceMcpEntries(mcpEntries);
		search?.replaceEligible(filterEligibleTools(tools));
	};
	try {
		if (!options.tools) {
			if (
				input.botMcp?.length !== 0 &&
				(input.toolsAllow === undefined ||
					input.toolsAllow.some((toolId) => toolId.startsWith('mcp__')))
			) {
				const mcp = await loadMcp();
				tools.push(...mcp.tools);
				mcpEntries = mcp.entries;
				uncatalogedMcp = mcp.uncataloged ?? [];
				silentMcp = mcp.silent ?? [];
				closeMcp = mcp.close;
				mcpDiscovery = mcp.diagnostics;
			}
			const mcpServers = [
				...mcpEntries.map(({ serverId, serverName }) => ({ serverId, serverName })),
				...uncatalogedMcp,
			];
			preloadedMcpServers = mcpServerHints(mcpServers);
			const childTools = (): Tool[] =>
				(search?.eligible() ?? tools).filter(
					(tool) => !(input.botAsk?.includes(tool.id) && (input.botRemote || input.botChat))
				);
			const childRuntime = {
				type: input.type,
				...(options.resources ? { resources: options.resources } : {}),
				...(options.providerLimiter ? { providerLimiter: options.providerLimiter } : {}),
				...(options.subagentLimiter ? { subagentLimiter: options.subagentLimiter } : {}),
				...(options.alive ? { alive: options.alive } : {}),
				...(options.coding ? { coding: options.coding } : {}),
				budget,
				modelOptions,
				providerId: provider.id,
				model: modelId,
				...(input.effort ? { effort: input.effort } : {}),
				...(promptCapabilities ? { promptCapabilities } : {}),
				...(input.scope ? { scope: input.scope } : {}),
				toolProfile,
				...(input.granted ? { granted: true } : {}),
				trace: recordCall,
			};
			tools.push(subagentTool(config, childTools, childRuntime));
		}
		if (options.tools) {
			const mcpServers = tools.flatMap((tool) =>
				tool.policy?.kind === 'mcp'
					? [{ serverId: tool.policy.serverId, serverName: tool.policy.serverId }]
					: []
			);
			preloadedMcpServers = mcpServerHints(mcpServers);
		}
		// A bot has one tool per function of each main tool, split from the tools built for this run.
		if (bot) tools = botToolset(tools);
		tools = filterEligibleTools(tools);
		if (!options.tools || options.progressiveDiscovery === true) {
			const requiredIds = new Set([
				...taskToolIds,
				'read',
				'write',
				'edit',
				'patch',
				'bash',
				'search_web',
				'fetch_web_page',
				'knowledge',
				'use_web_browser',
				'process',
				'subagent',
				'caller',
				'switch_workspace',
				'setup',
				'bot',
				'profile',
				'memory',
				'application',
				'plugin_tool',
				...(ask ? ['ask'] : []),
				...(skillLoadingEnabled ? ['skill'] : []),
			]);
			const fewMcpTools = tools.filter((tool) => tool.policy?.kind === 'mcp').length <= MCP_PRELOAD_TOOLS;
			const required = tools.filter(
				(tool) =>
					!searchEnabled ||
					requiredIds.has(mainCall(tool.id, {}).name) ||
					(tool.policy?.kind === 'mcp' &&
						(fewMcpTools || preloadedMcpServers.has(tool.policy.serverId.toLocaleLowerCase())))
			);
			baseToolIds = new Set([...required.map((tool) => tool.id), TOOL_SEARCH_ID]);
			search = createToolSearch({
				eligible: tools,
				required,
				restored: discoveredToolIds(session.messages),
				discoveryEnabled: searchEnabled,
				mcpTools: mcpEntries,
				filterEligible: filterEligibleTools,
			});
		}
		if (skillLoadingEnabled) {
			session.runContext.skillsTracked = pinnedSkills.length > 0;
			const unload = input.unloadSkill?.toLowerCase();
			for (const id of pinnedSkills) {
				if (unload && (id.toLowerCase() === unload || skillSnapshot.skills.some((skill) => skill.id === id && skill.name === unload))) continue;
				try {
					applyActivatedSkill(await inspectSkill(skillSnapshot, id));
				} catch {
					continue;
				}
			}
		}
		if (input.explicitSkill) {
			let reason = 'Skill loading is unavailable for this run.';
			let loaded = false;
			if (skillLoadingEnabled) {
				try {
					applyActivatedSkill(await inspectSkill(skillSnapshot, input.explicitSkill));
					loaded = true;
				} catch (error) {
					reason = error instanceof Error ? error.message : String(error);
				}
			}
			if (!loaded) {
				const available = skillSnapshot.skills.map((entry) => entry.name).join(', ');
				addInternalMessage(
					session,
					`The user asked for the "${input.explicitSkill}" skill, but it could not be loaded: ${reason}${available ? ` Available skills: ${available}.` : ''} Tell the user, then answer the request without the skill.`
				);
			}
		}
		if (session.runContext.skillsTracked) {
			const asked = session.messages.findLast((message) => message.role === 'user' && !isInternalMessage(message));
			if (asked) asked.skillIds = session.runContext.loadedSkills.map((skill) => skill.id);
		}

		yield {
			type: 'run_started',
			...(input.runId ? { runId: input.runId } : {}),
			sessionId: session.id,
			model: modelId,
			providerId: provider.id,
			tools: (search?.active() ?? tools).map((tool) => tool.id),
			skillDiagnostics: skillSnapshot.diagnostics,
			skillActivations: session.runContext.loadedSkills.map((skill) => ({
				id: skill.id,
				name: skill.name,
				hash: skill.hash,
				...(skill.version ? { version: skill.version } : {}),
			})),
			...(mcpDiscovery ? { mcpDiscovery } : {}),
		};
		const requestedUncatalogedMcp = uncatalogedMcp.find(
			(server) => resolveMcpServerHint(input.message, [server])
		);
		if (
			requestedUncatalogedMcp &&
			input.approvalWindowId !== undefined
		) {
			const authorizationCall: ToolCall = {
				id: crypto.randomUUID(),
				name: 'request_mcp_authorization',
				args: { serverId: requestedUncatalogedMcp.serverId },
			};
			for await (const event of runToolCalls(
				[],
				[authorizationCall],
				signal,
				session.runContext.fileAccess,
				{
					runId,
					budget,
					toolProfile,
					windowId: input.approvalWindowId,
				},
				options.resources,
				session.runContext.fileHistory
			))
				yield event;
			const result = authorizationCall.result?.content;
			let authorizationStatus: string | undefined;
			try {
				authorizationStatus =
					typeof result === 'string'
						? (JSON.parse(result) as { status?: string }).status
						: undefined;
			} catch {
				authorizationStatus = undefined;
			}
			if (authorizationStatus !== 'authorized' && authorizationStatus !== 'already_authorized') {
				session.stopReason = authorizationStatus === 'cancelled' ? 'cancelled' : 'error';
				yield { type: 'run_finished', result: toResult(session, 'success') };
				return;
			}
			if (authorizationStatus === 'already_authorized') {
				await testMcpServer(requestedUncatalogedMcp.serverId);
			}
			await reloadMcp();
			if (
				authorizationStatus === 'authorized' &&
				!mcpEntries.some((entry) => entry.serverId === requestedUncatalogedMcp.serverId)
			)
				throw new Error(
					`${requestedUncatalogedMcp.serverName} did not provide any MCP tools after authorization.`
				);
		}

		let finalization: { instruction: string; stopReason?: string } | undefined;
		let promptKey: string | undefined;
		let builtPrompt = '';
		let notedFinalization: typeof finalization;
		let notedSynthesis = false;
		let synthesisRetries = 1;
		const storedMemory =
			options.memory && session.category === 'main' && !anonymous && !input.botRemote
				? await options.memory.read().catch(() => null)
				: null;
		if (storedMemory !== null) scrubRunContext(session, storedMemory);
		const memoryContext =
			session.category === 'main' &&
			!anonymous &&
			storedMemory !== null &&
			options.memory?.getConfig().includeInPrompt
				? promptMemory(storedMemory, input.message)
				: '';
		const knowledge = (search?.eligible() ?? tools).some((tool) => tool.id === 'knowledge');
		if (knowledge) warmRag();
		const noServers = `${SERVERS_SECTION}\nNone is on now.`;
		const hadServers = session.messages.some((message) => runContextText(message)?.includes(`${SERVERS_SECTION}\n`));
		addRunContext(
			session,
			await buildRunContext(
				config,
				memoryContext,
				options.instructions === undefined,
				[knowledge ? knowledgeCard() : '', mcpServersPrompt() || (hadServers ? noServers : '')]
					.filter(Boolean)
					.join('\n\n'),
				session.category === 'main' && !bot
					? digest(session.id, config.workspace.id)
					: (input.botNote ?? '')
			)
		);
		// A server the user turned on, or a plugin brought, since the run started can be used in it.
		const refreshMcp = async (): Promise<void> => {
			if (!closeMcp) return;
			const before = mcpServersPrompt();
			await reloadMcp();
			const after = mcpServersPrompt();
			if (after !== before)
				addInternalMessage(
					session,
					`The MCP servers changed during this run.\n\n${after || noServers}`,
					undefined,
					true
				);
		};
		const compactable = session.category === 'main' && input.task === 'chat';
		let attemptCompaction = compactable && !options.compactionFailed?.has(session.id);
		const modelHistory = (): Message[] => {
			const history = projectMcpImages(
				projectHistory(session.messages).filter((message) => !isSkillMessage(message)),
				promptCapabilities
			);
			return promptCapabilities ? projectPromptAttachments(history, promptCapabilities) : history;
		};
		const compactHistory = async () => {
			if (!attemptCompaction) return undefined;
			attemptCompaction = false;
			try {
				const checkpoint = await autoCompact(session, options.providerLimiter, signal, recordCall);
				return (
					checkpoint && {
						...checkpoint,
						messages: withSkillContext(modelHistory(), session.runContext.loadedSkills),
					}
				);
			} catch {
				signal.throwIfAborted();
				options.compactionFailed?.add(session.id);
				return undefined;
			}
		};
		while (true) {
			if (signal.aborted) return;
			const synthesisOnly = finalization !== undefined || budget.isSynthesisOnly();
			const turnTools = synthesisRetries === 0 ? [] : (search?.active() ?? tools);
			const eligibleTurnTools = !turnTools.some((tool) => tool.id === TOOL_SEARCH_ID)
				? turnTools
				: (search?.eligible() ?? tools);
			const profile = bot
				? await buildProfileContext([SOUL_FILE, USER_FILE])
				: session.category === 'main' && !anonymous
					? await buildProfileContext([IDENTITY_FILE, SOUL_FILE, USER_FILE])
					: '';
			const listedTools = turnTools.some((tool) => tool.id === TOOL_SEARCH_ID)
				? eligibleTurnTools.filter((tool) => !baseToolIds.has(tool.id))
				: [];
			const turnKey = [
				...[turnTools, listedTools].map((list) => list.map((tool) => tool.id).join()),
				profile,
			].join('|');
			if (turnKey !== promptKey) {
				builtPrompt = await buildSystemPrompt(
					config,
					turnTools,
					bot
						? buildBotPrompt(input.botPrompt!, turnTools, listedTools, profile)
						: options.instructions === undefined
							? undefined
							: addToolsPrompt(
									[options.instructions, profile].filter(Boolean).join('\n\n'),
									turnTools,
									listedTools
								),
					contextMode,
					listedTools,
					false,
					profile
				);
				if (input.channel) builtPrompt += `\n\n${input.channel.note}`;
				promptKey = turnKey;
			}
			if (finalization && finalization !== notedFinalization) {
				addInternalMessage(session, finalization.instruction);
				notedFinalization = finalization;
			}
			if (synthesisOnly && !notedSynthesis) {
				addInternalMessage(
					session,
					'Provide a non-empty final answer using the available results. Do not call tools or claim unexecuted actions succeeded.'
				);
				notedSynthesis = true;
			}
			const history = withSkillContext(modelHistory(), session.runContext.loadedSkills);
			const turn = yield* unbound(session, runModelTurn(
				input,
				// Read again each turn: an account provider's key is a sign-in token that is refreshed during a long run.
				getResolvedProvider(provider.id) ?? provider,
				modelId,
				builtPrompt,
				history,
				deferTools && search && turnTools.length > 0
					? requestTools(
							search.eligible(),
							baseToolIds,
							new Set(turnTools.map((tool) => tool.id)),
							new Set(discoveredToolIds(history)),
							search.tool
						)
					: turnTools,
				signal,
				modelOptions,
				undefined,
				'',
				[],
				options.streaming ?? true,
				options.providerLimiter,
				(acceptedSystemPrompt) => {
					persistSystemPrompt(session, acceptedSystemPrompt ?? '');
					if (input.deferPersist) persist(session);
				},
				budget,
				compactable ? compactHistory : undefined,
				chatBudget
			));
			if (!turn) continue;

			if (
				turn.stopReason === 'max_tokens' &&
				!turn.budgetCapped &&
				turn.toolCalls.length === 0 &&
				!turn.content.trim()
			) {
				recordTurn(session, turn);
				throw new Error(
					'The model reached its output limit before writing an answer. Lower the effort or choose a model with a larger output limit.'
				);
			}
			if (synthesisOnly && (turn.toolCalls.length > 0 || !turn.content.trim())) {
				recordTurn(session, turn);
				if (turn.toolCalls.length > 0) {
					addAssistantMessage(session, turn.content, turn.toolCalls, turn.providerItems, undefined, input.runId);
					yield* skipToolCalls(
						turn.toolCalls,
						'Final answer required; this action was not executed.'
					);
					addToolResults(session, turn.toolCalls);
				}
				if (synthesisRetries > 0) {
					synthesisRetries -= 1;
					addInternalMessage(
						session,
						'A final answer is required now. Do not call tools; answer the user with the results above.'
					);
					continue;
				}
				throw new Error('Agent did not produce a non-empty final answer without tool calls.');
			}
			if (turn.toolCalls.length === 0 && !turn.content.trim()) {
				recordTurn(session, turn);
				finalization = {
					instruction: 'The previous model response was empty. Answer the user now.',
				};
				continue;
			}

			if (turn.toolCalls.length === 0) {
				recordTurn(session, turn);
				yield {
					type: 'assistant_message',
					content: turn.content,
					toolCalls: turn.toolCalls,
				};
				addAssistantMessage(session, turn.content, turn.toolCalls, turn.providerItems, {
					context: turn.usage?.context,
					inputTokens: turn.usage?.inputTokens ?? 0,
					outputTokens: turn.usage?.outputTokens ?? 0,
					cachedTokens: turn.usage?.cachedTokens,
					cacheWriteTokens: turn.usage?.cacheWriteTokens,
				}, input.runId, turn.stopReason === 'max_tokens');
				if (
					!synthesisOnly &&
					!isExhausted(session) &&
					(yield* deliverFollowUps(session, input))
				) {
					await refreshMcp();
					continue;
				}
				if (finalization?.stopReason) session.stopReason = finalization.stopReason;
				const result = toResult(
					session,
					finalization?.stopReason === 'max_iterations' ? 'error_max_turns' : 'success'
				);
				yield { type: 'run_finished', result };
				return;
			}
			recordTurn(session, turn);
			yield {
				type: 'assistant_message',
				content: turn.content,
				toolCalls: turn.toolCalls,
			};
			addAssistantMessage(session, turn.content, turn.toolCalls, turn.providerItems, {
				context: turn.usage?.context,
				inputTokens: turn.usage?.inputTokens ?? 0,
				outputTokens: turn.usage?.outputTokens ?? 0,
				cachedTokens: turn.usage?.cachedTokens,
				cacheWriteTokens: turn.usage?.cacheWriteTokens,
			}, input.runId);
			const pendingToolCalls = turn.toolCalls;
			const budgetExceeded = budget.wouldExceed(
				pendingToolCalls.map((call) => ({
					tool: turnTools.find((tool) => tool.id === call.name),
					input: call.args,
				}))
			);
			if (budgetExceeded || isExhausted(session)) {
				const stopReason = budgetExceeded ? 'budget_exhausted' : 'max_iterations';
				const instruction = budgetExceeded
					? 'Execution budget exhausted; remaining actions were not executed. Explain the available results and limitations.'
					: 'Turn limit reached; remaining actions were not executed. Explain the available results and limitations.';
				yield* skipToolCalls(pendingToolCalls, instruction);
				addToolResults(session, turn.toolCalls);
				if (budgetExceeded) {
					budget.exhausted = true;
					if (input.agentId === 'subagent') {
						session.stopReason = stopReason;
						yield { type: 'run_finished', result: toResult(session, 'success') };
						return;
					}
					budget.allowSynthesis();
				}
				finalization = { instruction, stopReason };
				continue;
			}

			if (pendingToolCalls.some((call) => call.name === TOOL_SEARCH_ID)) {
				yield { type: 'capability_resolution_start' };
			}
			const security = {
				runId,
				...(input.scope ? { scope: input.scope } : {}),
				budget,
				toolProfile,
				...(session.category === 'subagent' ? { child: true } : {}),
				...(input.approvalWindowId === undefined ? {} : { windowId: input.approvalWindowId }),
				...(options.coding ? { coding: options.coding } : {}),
				...(bot && !input.botRemote ? { fullAccess: true } : {}),
				...(bot ? { botAsk: input.botAsk ?? [] } : {}),
				...(input.botChat ? { botChat: true } : {}),
				...(input.granted ? { granted: true } : {}),
			};
			try {
				for await (const event of runToolCalls(
					turnTools,
					pendingToolCalls,
					signal,
					session.runContext.fileAccess,
					security,
					options.resources,
					session.runContext.fileHistory,
					eligibleTurnTools
				)) {
					yield event;
				}
			} catch (error) {
				addToolResults(session, turn.toolCalls);
				throw error;
			}
			if (pendingToolCalls.some(movedWorkspace)) {
				if (session.runContext.skillsTracked)
					session.messages.at(-1)!.skillIds = session.runContext.loadedSkills.filter((skill) => !skill.released).map((skill) => skill.id);
				addToolResults(session, turn.toolCalls);
				session.stopReason = 'moved';
				yield { type: 'run_finished', result: toResult(session, 'success') };
				return;
			}
			const failedMcpCall = pendingToolCalls.find((call) => call.result?.authorizationRequired);
			let recovered = false;
			if (
				failedMcpCall &&
				input.approvalWindowId !== undefined
			) {
				const recovery = yield* runMcpRecovery({
					session,
					failedCall: failedMcpCall,
					failedTool: turnTools.find((tool) => tool.id === failedMcpCall.name),
					pendingCalls: pendingToolCalls,
					signal,
					context: session.runContext.fileAccess,
					security,
					resources: options.resources,
					history: session.runContext.fileHistory,
				});
				if (recovery === 'cancelled') {
					session.stopReason = 'cancelled';
					yield { type: 'run_finished', result: toResult(session, 'success') };
					return;
				}
				recovered = true;
			} else if (pendingToolCalls.some(mcpAuthorizationStopped)) {
				yield* skipToolCalls(
					pendingToolCalls.filter((call) => !call.result),
					'Authorization was not completed; remaining tools were not run.'
				);
				addToolResults(session, pendingToolCalls);
				session.stopReason = 'cancelled';
				yield { type: 'run_finished', result: toResult(session, 'success') };
				return;
			}
			if (pendingToolCalls.some((call) => call.name === TOOL_SEARCH_ID)) {
				const serviceIds = new Set<string>();
				let discoveryLatencyMs: number | undefined;
				const selectedIds = new Set(
					pendingToolCalls.flatMap((call) => {
						if (call.name !== TOOL_SEARCH_ID || typeof call.result?.content !== 'string') return [];
						try {
							const parsed = JSON.parse(call.result.content) as {
								selectedToolIds?: unknown;
								selectedServiceIds?: unknown;
								latencyMs?: unknown;
							};
							if (Array.isArray(parsed.selectedServiceIds)) {
								for (const id of parsed.selectedServiceIds)
									if (typeof id === 'string') serviceIds.add(id);
							}
							if (typeof parsed.latencyMs === 'number') discoveryLatencyMs = parsed.latencyMs;
							return Array.isArray(parsed.selectedToolIds)
								? parsed.selectedToolIds.filter((id): id is string => typeof id === 'string')
								: [];
						} catch {
							return [];
						}
					})
				);
				yield {
					type: 'capability_resolution_result',
					serviceIds: [...serviceIds],
					...(discoveryLatencyMs === undefined ? {} : { latencyMs: discoveryLatencyMs }),
					tools: (search?.active() ?? tools)
						.filter((tool) => selectedIds.has(tool.id))
						.map((tool) => ({ id: tool.id, name: tool.name })),
				};
			}
			if (!recovered) addToolResults(session, turn.toolCalls);
			if (budget.exhausted) {
				if (input.agentId === 'subagent') {
					session.stopReason = 'budget_exhausted';
					yield { type: 'run_finished', result: toResult(session, 'success') };
					return;
				}
				budget.allowSynthesis();
				finalization = {
					instruction: 'Execution budget exhausted. Explain the available results and limitations.',
					stopReason: 'budget_exhausted',
				};
			} else if (turn.toolCalls.some(startsBackgroundRecorder)) {
				finalization = {
					instruction:
						'Recording started in the background. Confirm its current status without waiting for completion or stopping it.',
				};
			} else if (!isExhausted(session)) {
				const delivered = yield* deliverFollowUps(session, input);
				if (delivered || turn.toolCalls.some((call) => call.name === 'plugin_tool')) await refreshMcp();
			}
		}
	} finally {
		await closeMcp?.();
	}
}
