import { promptMemory } from '../../memory/prompt';
import { scrubRunContext } from '../session/session_scrub_run_context';
import type { MemoryService } from '../../../shared/memory_types';
import { getResolvedProvider } from '../../settings_store';
import { isAnonymous } from '../session/session_is_anonymous';
import { getModelOptions, getRunBudget, getToolConfiguration } from '../agent_store';
import { getAgentProfileModel } from '../agent_profiles';
import {
	addAssistantMessage,
	addToolResults,
	addUserMessage,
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
	buildRunContext,
	buildSystemPrompt,
	buildWorkspaceContext,
	resolveContextMode,
} from '../system';
import { userTexts } from './run_user_texts';
import { deliverFollowUps } from './run_follow_ups';
import { discoveredToolIds } from './run_discovered';
import { loadMcpTools } from '../tools/mcp/loader';
import { requestMcpAuthorizationTool } from '../tools/mcp/authorize';
import { testMcpServer } from '../../mcp';
import { listSkillsTool } from '../tools/skills/list_skills';
import { loadSkillTool } from '../tools/skills/load_skill';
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
import { filterProfileTools, filterTools } from './run_tools';
import { activePersona } from '../../personas/active';
import { personaSkills } from '../../personas/skills';
import { wanted } from '../../personas/wanted';
import { addPersonaPrompt } from '../system/persona';
import { isAgentToolAllowedForProfile } from '../../../shared/agent_tools';
import { pinnedSkillIds } from './run_skill_ids';
import { createSkillRegistrySnapshot, inspectSkill } from '../skills';
import type { SkillLoadResult } from '../../../shared/skills_types';
import type { KeyedLimiter } from '../limiter';
import type { KeyedMutex } from '../mutex';
import type { ExecSandbox } from '../sandbox';
import { builtinTools } from './run_builtin_tools';
import { knowledgeCard } from '../knowledge/rag/card';
import { warmRag } from '../knowledge/rag/warm';
import { undoFileTool } from '../tools/core/undo';
import { redoFileTool } from '../tools/core/redo';
import type { RunStop } from '../extension';
import { projectPromptAttachments, resolvePromptInputCapabilities } from '../attachments';
import { createBackgroundBrowser } from '../tools/web/browser/background';
import { ChatRunBudget, RunBudgetStopped } from '../execution/chat_budget';
import { ExecutionBudget } from '../execution/budget';
import { skipToolCalls } from './skip';
import { startsBackgroundRecorder } from './recorder';
import { createToolSearch, TOOL_SEARCH_ID, type ToolSearch } from './run_discovery';
import path from 'node:path';
import { agentLocation } from '../../shared/agent_location';
import { profileStatus } from '../system/system_profile_status';
import { completeBootstrapTool } from '../tools/assistant/complete_bootstrap';
import { updateIdentityTool } from '../tools/identity/update';
import { updateSoulTool } from '../tools/soul/update';
import { updateUserTool } from '../tools/user/update';
import { rememberTool } from '../tools/memory/remember';
import { forgetTool } from '../tools/memory/forget';
import { agentTool } from '../tools/agent/agent';
import type { CodingSessions } from '../../coding/background';
import { digest } from '../../events/digest';
import { getMessaging } from '../../messaging/current';
import { requestsSkillTools } from './run_skill_request';
import { resolveMcpServerHint } from './run_mcp_hint';
import { resolveContextWindow } from '../../models/context';
import { requestedTaskTools } from './run_task_request';
import { isSkillMessage } from './run_skill_message';
import { withSkillContext } from './run_skill_context';
import { requestTools } from './run_request_tools';
import { metadata } from '../../models/adapters/llm/metadata';

export interface StreamOptions {
	tools?: Tool[];
	memory?: MemoryService;
	coding?: CodingSessions;
	instructions?: string;
	streaming?: boolean;
	resources?: KeyedMutex;
	providerLimiter?: KeyedLimiter;
	subagentLimiter?: KeyedLimiter;
	budget?: ExecutionBudget;
	modelOptions?: Record<string, unknown>;
	sandbox?: ExecSandbox;
	progressiveDiscovery?: boolean;
	compactionFailed?: Set<string>;
}

const MAX_TOOL_CALLS = 100;
const MAX_TOOL_OUTPUT_BYTES = 2_000_000;
const MAX_PAID_TOOL_CALLS = 3;
const PERSONAL_TOOL_IDS = new Set([
	'get_identity',
	'update_identity',
	'get_soul',
	'update_soul',
	'get_user',
	'update_user',
	'complete_bootstrap',
	'remember',
	'forget',
]);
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
		for await (const event of loop(config, session, input, signal, options, browser?.tool)) {
			tryAppendRun(session, event);
			yield event;
			if (event.type === 'run_finished') terminal = true;
		}
	} catch (error) {
		if (error instanceof RunBudgetStopped) {
			session.stopReason = 'budget_exhausted';
			const event = { type: 'run_finished', result: toResult(session, 'success') } as const;
			tryAppendRun(session, event);
			yield event;
			return;
		}
		const errorEvent = {
			type: 'run_error',
			message: error instanceof Error ? error.message : String(error),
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
	const modelOptions =
		options.modelOptions ??
		structuredClone(
			(input.toolProfile ?? 'chat') === 'chat' ? getModelOptions() : selectedModel.options
		);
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
	const extension = input.extension;
	const restricted = extension?.restricted === true;
	const ask = input.type !== 'background' && extension?.ask !== false;
	let mcpServerHint: string | undefined;
	const anonymous = session.category === 'main' && isAnonymous(session.sessionsPath, session.id);
	const bootstrap =
		!anonymous &&
		!options.tools &&
		session.category === 'main' &&
		!restricted &&
		path.resolve(config.location) === path.resolve(agentLocation()) &&
		(await profileStatus()).missing.length > 0;
	const persona = bootstrap ? undefined : activePersona();
	const personaTools = persona?.manifest.requires?.tools;
	const filterRuntimeTools = (candidates: Tool[]): Tool[] =>
		filterProfileTools(candidates, toolProfile, input.approvalWindowId !== undefined).filter((tool) =>
			isAgentToolAllowedForProfile(toolProfile, tool.policy ?? { kind: 'builtin', id: tool.id })
		);
	const toolIdEnabled = (id: string): boolean =>
		!bootstrap &&
		(input.toolsAllow === undefined || input.toolsAllow.includes(id)) &&
		!input.toolsDeny?.includes(id) &&
		(personaTools?.allow === undefined || personaTools.allow.includes(id)) &&
		!personaTools?.deny?.includes(id) &&
		getToolConfiguration(toolProfile, { kind: 'builtin', id }).permission !== 'deny' &&
		isAgentToolAllowedForProfile(toolProfile, { kind: 'builtin', id });
	const chatTexts = [input.message, ...userTexts(session.messages)];
	const pinnedSkills = options.tools ? [] : pinnedSkillIds(session.messages);
	const skillToolsRequested =
		chatTexts.some((text, index) =>
			requestsSkillTools(text, index === 0 ? input.explicitSkill : undefined)
		) || pinnedSkills.length > 0;
	const taskToolIds = [...new Set(chatTexts.flatMap(requestedTaskTools))];
	const mcpServerHints = (servers: Array<{ serverId: string; serverName: string }>): Set<string> =>
		new Set(chatTexts.flatMap((text) => resolveMcpServerHint(text, servers) ?? []));
	let preloadedMcpServers = new Set<string>();
	const skillLoadingEnabled = toolIdEnabled('load_skill');
	const skillListingEnabled = skillToolsRequested && toolIdEnabled('list_skills');
	const searchEnabled = toolIdEnabled('tool_search');
	const skillSnapshot =
		skillLoadingEnabled || skillListingEnabled
			? personaSkills(createSkillRegistrySnapshot('kucedr'), persona)
			: { skills: [], invalid: [], diagnostics: [] };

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
	const contextMode = anonymous
		? 'minimal'
		: await resolveContextMode(
				config,
				input.contextMode,
				session.category,
				restricted,
				options.instructions !== undefined
			);

	let tools: Tool[] = options.tools
		? [...options.tools]
		: bootstrap
			? [
					...[updateIdentityTool, updateSoulTool, updateUserTool].map((tool): Tool => ({
						...tool,
						capability: { effects: ['write', 'persistence'] },
					})),
					completeBootstrapTool,
				]
			: builtinTools(options.sandbox!, {
					ask,
					readOnlyShell: extension?.readOnlyShell === true,
					restricted,
				});
	if (backgroundBrowser)
		tools = tools.map((tool) => (tool.id === backgroundBrowser.id ? backgroundBrowser : tool));
	if (!options.tools && !bootstrap && !restricted) {
		tools.push(
			undoFileTool(session.runContext.fileHistory),
			redoFileTool(session.runContext.fileHistory)
		);
		if (session.category === 'main' && options.memory && !anonymous)
			tools.push(rememberTool(options.memory, session.id), forgetTool(options.memory));
		if (session.category === 'main' && options.coding?.available())
			tools.push(agentTool(options.coding));
	}
	if (anonymous) tools = tools.filter((tool) => !PERSONAL_TOOL_IDS.has(tool.id));
	const extended = !options.tools && !bootstrap;
	const extensionTools = extended ? (extension?.tools ?? []) : [];
	const filterEligibleTools = (candidates: Tool[]): Tool[] => {
		return filterRuntimeTools(
			filterTools(
				filterTools(candidates, input.toolsAllow, input.toolsDeny),
				personaTools?.allow,
				personaTools?.deny
			).filter((tool) => !extension || extension.allows(tool))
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
		});
	};
	if (!options.tools && skillListingEnabled) tools.push(listSkillsTool(skillSnapshot));
	if (!options.tools && skillLoadingEnabled) {
		const activationTool = loadSkillTool(skillSnapshot, applyActivatedSkill);
		if (activationTool) tools.push(activationTool);
	}

	let closeMcp: (() => Promise<void>) | undefined;
	let mcpDiscovery: McpDiscoveryDiagnostics | undefined;
	let mcpEntries: import('./run_discovery').DiscoveredMcpTool[] = [];
	let uncatalogedMcp: Array<{ serverId: string; serverName: string }> = [];
	try {
		if (!options.tools) {
			if (
				!bootstrap &&
				!restricted &&
				(input.toolsAllow === undefined ||
					input.toolsAllow.some((toolId) => toolId.startsWith('mcp__')))
			) {
				const mcp = await loadMcpTools(signal, persona && wanted(persona.manifest, 'mcp'));
				tools.push(...mcp.tools);
				mcpEntries = mcp.entries;
				uncatalogedMcp = mcp.uncataloged ?? [];
				closeMcp = mcp.close;
				mcpDiscovery = mcp.diagnostics;
			}
			const mcpServers = [
				...mcpEntries.map(({ serverId, serverName }) => ({ serverId, serverName })),
				...uncatalogedMcp,
			];
			mcpServerHint = resolveMcpServerHint(input.message, mcpServers);
			preloadedMcpServers = mcpServerHints(mcpServers);
			const childTools = (): Tool[] =>
				(search?.eligible() ?? tools).filter((tool) => !extensionTools.includes(tool));
			const childRuntime = {
				type: input.type,
				...(extension ? { extension: extension.child() } : {}),
				...(options.resources ? { resources: options.resources } : {}),
				...(options.providerLimiter ? { providerLimiter: options.providerLimiter } : {}),
				...(options.subagentLimiter ? { subagentLimiter: options.subagentLimiter } : {}),
				...(options.coding ? { coding: options.coding } : {}),
				budget,
				modelOptions,
				providerId: provider.id,
				model: modelId,
				...(input.effort ? { effort: input.effort } : {}),
				...(promptCapabilities ? { promptCapabilities } : {}),
				...(input.scope ? { scope: input.scope } : {}),
				toolProfile,
				trace: recordCall,
			};
			if (!bootstrap) tools.push(subagentTool(config, childTools, childRuntime));
			tools.push(...extensionTools);
		}
		if (options.tools) {
			const mcpServers = tools.flatMap((tool) =>
				tool.policy?.kind === 'mcp'
					? [{ serverId: tool.policy.serverId, serverName: tool.policy.serverId }]
					: []
			);
			mcpServerHint = resolveMcpServerHint(input.message, mcpServers);
			preloadedMcpServers = mcpServerHints(mcpServers);
		}
		tools = filterEligibleTools(tools);
		if (!bootstrap && (!options.tools || options.progressiveDiscovery === true)) {
			const requiredIds = new Set([
				...taskToolIds,
				'read',
				'write',
				'edit',
				'patch',
				'bash',
				'search_web',
				'fetch_web_page',
				'query_knowledge',
				'use_web_browser',
				'case_captures',
				'process',
				'subagent',
				'agent',
				'undo',
				'redo',
				'complete_bootstrap',
				'update_identity',
				'update_soul',
				'update_user',
				'remember',
				'forget',
				'load_script',
				'run_script',
				...(ask ? ['ask'] : []),
				...extensionTools.map((tool) => tool.id),
				...(skillListingEnabled ? ['list_skills'] : []),
				...(skillLoadingEnabled ? ['load_skill'] : []),
			]);
			const required = tools.filter(
				(tool) =>
					!searchEnabled ||
					requiredIds.has(tool.id) ||
					(tool.policy?.kind === 'mcp' &&
						preloadedMcpServers.has(tool.policy.serverId.toLocaleLowerCase()))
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
				if (id.toLowerCase() === unload) continue;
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

		yield {
			type: 'run_started',
			...(input.runId ? { runId: input.runId } : {}),
			sessionId: session.id,
			modeIds: session.modeIds ?? [],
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
			(server) => server.serverId.toLocaleLowerCase() === mcpServerHint
		);
		if (
			requestedUncatalogedMcp &&
			input.approvalWindowId !== undefined &&
			!restricted
		) {
			const authorizationCall: ToolCall = {
				id: crypto.randomUUID(),
				name: 'request_mcp_authorization',
				args: { serverId: requestedUncatalogedMcp.serverId },
			};
			for await (const event of runToolCalls(
				[requestMcpAuthorizationTool()],
				[authorizationCall],
				signal,
				session.runContext.fileAccess,
				{
					runId,
					budget,
					...(extension ? { extension } : {}),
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
				const listed = await testMcpServer(requestedUncatalogedMcp.serverId);
				if (!listed.ok) throw new Error(listed.error ?? 'Failed to load MCP tools.');
			}
			if (authorizationStatus === 'authorized' || authorizationStatus === 'already_authorized') {
				await closeMcp?.();
				const refreshed = await loadMcpTools(signal, persona && wanted(persona.manifest, 'mcp'));
				tools = [...tools.filter((tool) => tool.policy?.kind !== 'mcp'), ...refreshed.tools];
				mcpEntries = refreshed.entries;
				closeMcp = refreshed.close;
				mcpDiscovery = refreshed.diagnostics;
				search?.replaceMcpEntries(mcpEntries);
				search?.replaceEligible(filterEligibleTools(tools));
				if (!mcpEntries.some((entry) => entry.serverId === requestedUncatalogedMcp.serverId))
					throw new Error(
						`${requestedUncatalogedMcp.serverName} did not provide any MCP tools after authorization.`
					);
			}
		}

		let finalization: { instruction: string; stopReason?: string } | undefined;
		let continued = false;
		let nudges = 3;
		let promptKey: string | undefined;
		let builtPrompt = '';
		let notedFinalization: typeof finalization;
		let notedSynthesis = false;
		let notedExtensionContext = '';
		let synthesisRetries = 1;
		const storedMemory =
			options.memory && session.category === 'main' && !anonymous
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
		const knowledge = (search?.eligible() ?? tools).some((tool) => tool.id === 'query_knowledge');
		if (knowledge) warmRag();
		addRunContext(
			session,
			await buildRunContext(
				config,
				memoryContext,
				options.instructions === undefined,
				knowledge ? knowledgeCard() : '',
				session.category === 'main'
					? [digest(session.id, config.workspace.id), getMessaging()?.digest() ?? ''].filter(Boolean).join('\n\n')
					: ''
			)
		);
		const compactable = session.category === 'main' && input.task === 'chat' && !restricted;
		let attemptCompaction = compactable && !options.compactionFailed?.has(session.id);
		const modelHistory = (): Message[] => {
			const history = projectHistory(session.messages).filter(
				(message) => !isSkillMessage(message)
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
			const turnKey = [turnTools, eligibleTurnTools]
				.map((list) => list.map((tool) => tool.id).join())
				.join('|');
			if (turnKey !== promptKey) {
				builtPrompt = addPersonaPrompt(
					await buildSystemPrompt(
						config,
						turnTools,
						options.instructions,
						contextMode,
						turnTools.some((tool) => tool.id === 'load_skill') ? skillSnapshot.skills : [],
						eligibleTurnTools,
						false
					),
					persona
				);
				promptKey = turnKey;
			}
			let systemPrompt = builtPrompt;
			const extensionContext = extended ? (extension?.context() ?? '') : '';
			if (extensionContext && extensionContext !== notedExtensionContext) {
				addInternalMessage(session, extensionContext);
				notedExtensionContext = extensionContext;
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
			if (!anonymous) {
				const workspaceContext = await buildWorkspaceContext(
					config,
					contextMode === 'workspace' || session.category === 'main' ? 'full' : 'core'
				);
				systemPrompt += `\n\n${workspaceContext}`;
			}
			if (extension?.prompt) systemPrompt += `\n\n${extension.prompt}`;
			const history = withSkillContext(modelHistory(), session.runContext.loadedSkills);
			const turn = yield* runModelTurn(
				input,
				provider,
				modelId,
				systemPrompt,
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
				extension?.protectedPrompt ?? '',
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
			);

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
			const stop: RunStop =
				turn.toolCalls.length === 0 && extension
					? extension.stop(turn.content, {
							retry: !finalization,
							continue:
								extended && !synthesisOnly && !continued && nudges > 0 && !isExhausted(session),
						})
					: { kind: 'accept' };
			if (stop.kind === 'retry') {
				recordTurn(session, turn);
				finalization = { instruction: stop.instruction };
				continue;
			}
			if (stop.kind === 'continue') {
				recordTurn(session, turn);
				yield { type: 'assistant_message', content: turn.content, toolCalls: turn.toolCalls };
				addAssistantMessage(session, turn.content, turn.toolCalls, turn.providerItems, {
					context: turn.usage?.context,
					inputTokens: turn.usage?.inputTokens ?? 0,
					outputTokens: turn.usage?.outputTokens ?? 0,
					cachedTokens: turn.usage?.cachedTokens,
					cacheWriteTokens: turn.usage?.cacheWriteTokens,
				}, input.runId);
				addUserMessage(session, [{ type: 'text', internal: true, text: stop.message }]);
				continued = true;
				nudges -= 1;
				continue;
			}
			continued = false;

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
				)
					continue;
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

			if (pendingToolCalls.some((call) => call.name === 'tool_search')) {
				yield { type: 'capability_resolution_start' };
			}
			const security = {
				runId,
				...(input.scope ? { scope: input.scope } : {}),
				budget,
				...(extension ? { extension } : {}),
				toolProfile,
				...(session.category === 'subagent' ? { child: true } : {}),
				...(input.approvalWindowId === undefined ? {} : { windowId: input.approvalWindowId }),
				...(options.coding ? { coding: options.coding } : {}),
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
			const failedMcpCall = pendingToolCalls.find((call) => call.result?.authorizationRequired);
			let recovered = false;
			if (
				failedMcpCall &&
				input.approvalWindowId !== undefined &&
				!restricted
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
			if (pendingToolCalls.some((call) => call.name === 'tool_search')) {
				const serviceIds = new Set<string>();
				let discoveryLatencyMs: number | undefined;
				const selectedIds = new Set(
					pendingToolCalls.flatMap((call) => {
						if (call.name !== 'tool_search' || typeof call.result?.content !== 'string') return [];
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
				yield* deliverFollowUps(session, input);
			}
		}
	} finally {
		await closeMcp?.();
	}
}
