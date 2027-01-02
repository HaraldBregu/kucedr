import type { RuntimeEvent, Tool, ToolCall } from '../types';
import { fileToolState, isFileCreation, rememberTool, type FileAccessContext } from '../context';
import { currentWorkspace } from '../../workspaces/current';
import {
	addPermissionRule,
	getPermissions,
	resolvePermission,
	waitForToolPermission,
	type PermissionMode,
	type ToolAccess,
} from '../permissions';
import { approvedGrants } from '../permissions/approved';
import { inputFingerprint } from '../permissions/input_fingerprint';
import { recordUse } from '../permissions/record';
import { capabilityScope } from '../permissions/scope';
import { redactApprovalInput } from '../permissions/redact_approval_input';
import { formatToolOutput } from './run_common';
import { limitToolOutput } from './run_limit_output';
import { untrusted } from './untrusted';
import { ImageOutput } from '../tools/image_output';
import type { ChildOutcome } from '../tools/core/subagents';
import { named } from '../tools/mcp/named';
import type { KeyedMutex } from '../mutex';
import type { AgentUserInputQuestion } from '../../../shared/agent_types';
import { waitForUserInput } from '../user_input/user_input_pending';
import { realPath } from '../../shared/real_path';
import { captureFiles } from '../history/capture';
import { recordFileOperation } from '../history/record';
import type { FileHistory } from '../history/types';
import { executionScope, type ExecutionScope } from '../execution/scope';
import { logCase } from '../../case/log';
import { authorizedPaths } from '../permissions/access';
import type { ExecutionBudget } from '../execution/budget';
import { captureAccess } from '../permissions/capture_access';
import { getSites, listed, setSites } from '../sandbox/sites';
import { makeParents } from '../sandbox/parents';
import { getToolConfiguration, setToolProfileTool } from '../agent_store';
import { getAgentProfileGrant, getAgentToolDefault, setAgentProfileTool } from '../agent_profiles';
import { inUse } from '../permissions/inuse';
import { needsApproval } from '../permissions/approval';
import { pluginTool } from '../permissions/plugin';
import { approveCapabilities } from '../../plugins/plugins_capabilities';
import {
	isAgentToolAllowedForProfile,
	isAgentToolConfigurable,
	type AgentToolProfileId,
	type AgentToolScope,
} from '../../../shared/agent_tools';
import { isAnonymous } from '../session/session_is_anonymous';
import { getMcpOauth } from '../../mcp';
import { mcpAuthorizationRequired } from './mcp_authorization_required';
import { checkMcpAuthorization } from './mcp_authorization_check';
import { runPluginHooks } from '../../plugins';
import { sent } from '../../mask/sent';
import { outbound } from '../../shield/outbound';
import { emit, emitLimited } from '../../events';
import type { CodingSessions } from '../../coding/background';
import { mainCall } from '../../../shared/main_call';
import { phrase } from '../../phrase';

export interface ToolCallSecurityContext {
	runId: string;
	scope?: ExecutionScope;
	budget?: ExecutionBudget;
	windowId?: number;
	toolProfile?: AgentToolProfileId;
	child?: boolean;
	// One of the user's own bots: a tool set to ask runs unasked; a call that asks for what it touches does not.
	fullAccess?: boolean;
	// Set on every bot run: the tools that ask the user first; without a chat to ask in, they are refused.
	askFirst?: readonly string[];
	// A chat with the user: any window that shows it can answer, also when none started the run.
	answerable?: boolean;
	// A chat that came from a channel: nobody there can approve anything, so a call that would ask runs. What is refused for
	// everyone stays refused.
	granted?: boolean;
	coding?: Pick<CodingSessions, 'holder'>;
}

export async function* runToolCall(
	resolved: Tool | 'unloaded' | undefined,
	toolCall: ToolCall,
	signal?: AbortSignal,
	context?: FileAccessContext,
	security: ToolCallSecurityContext = { runId: 'internal' },
	resources?: KeyedMutex,
	history?: FileHistory
): AsyncGenerator<RuntimeEvent, void> {
	const startedAtMs = Date.now();
	const tool = resolved === 'unloaded' ? undefined : resolved;
	let canonicalInput = toolCall.args;
	// A bot's one-function tool is checked as the main tool call it stands for.
	const main = mainCall(toolCall.name, toolCall.args);
	const screenSelection = main.name === 'application' && main.input.action === 'record_select_source';
	const carried = outbound(main.name, main.input.action) ? sent(toolCall.masked, toolCall.args) : [];
	let parseError: unknown;
	let access: ReturnType<typeof captureAccess> = [];
	let toolAccess: ToolAccess = {};
	const answerable = security.windowId !== undefined || security.answerable === true;
	const scope: ExecutionScope = {
		...(security.scope ?? {
			ownerId: `run:${security.runId}`,
			source: security.windowId === undefined ? 'child' : 'interactive',
			sessionId: security.runId,
			runId: security.runId,
		}),
		...(security.toolProfile ? { profile: security.toolProfile } : {}),
		interactive: answerable,
	};
	const actor = `${scope.source === 'interactive' ? 'chat' : scope.source}/${scope.sessionId}`;
	const declaredAccess = (): ToolAccess =>
		executionScope.run(scope, () => tool?.access?.(canonicalInput) ?? {});
	let accessTargets: string[] = [];
	if (tool && !('__unparsed' in toolCall.args)) {
		try {
			canonicalInput = tool.parseInput(toolCall.args);
			toolCall.args = canonicalInput;
			toolAccess = declaredAccess();
			accessTargets = [
				...(toolAccess.read ?? []),
				...(toolAccess.write ?? []),
				...(toolAccess.exec ?? []),
			].map(realPath);
			access = captureAccess(accessTargets);
		} catch (error) {
			parseError = error;
		}
	}
	const state = fileToolState(toolCall.name, canonicalInput, currentWorkspace().files);
	const createsFile = state ? isFileCreation(state) : false;

	yield {
		type: 'tool_call_start',
		toolCallId: toolCall.id,
		toolName: toolCall.name,
		input: canonicalInput,
	};

	let output: unknown;
	let images: ImageOutput['images'] = [];
	let isError: boolean | undefined;
	let authorizationRequired: ReturnType<typeof mcpAuthorizationRequired>;
	let permissionOutcome:
		| 'allow'
		| 'deny'
		| 'approve'
		| 'approve_hour'
		| 'approve_always'
		| 'reject'
		| undefined;
	let grant: 'timed' | 'standing' | undefined;
	let usedScope: AgentToolScope = 'spend';

	const holder = (targets: readonly string[]) => security.coding?.holder(currentWorkspace().id, targets);
	let held: ReturnType<typeof holder>;
	let hookedTool: Record<string, unknown> | undefined;
	let abortError: { reason: unknown } | undefined;
	let budgetError: string | undefined;
	const exhausted = (): boolean =>
		Boolean((budgetError = security.budget?.admit(tool, canonicalInput)));
	const authorization = toolCall.name === 'request_mcp_authorization';
	if (authorization && exhausted()) {
		output = budgetError;
		isError = true;
	} else if (authorization) {
		if (security.windowId === undefined || (security.toolProfile && security.toolProfile !== 'chat')) {
			output = 'Error: MCP authorization is only available in an interactive chat run.';
			isError = true;
		} else {
			try {
				const checked = checkMcpAuthorization(canonicalInput);
				if (checked.status !== 'authorization_required') {
					output = checked;
				} else {
					const requestId = crypto.randomUUID();
					const fingerprint = inputFingerprint(canonicalInput);
					const expiresAtMs = Date.now() + 7 * 24 * 60 * 60_000;
					const questions: AgentUserInputQuestion[] = [
						{
							id: 'mcp-authorization',
							header: 'MCP',
							question: `Authorize ${checked.serverName ?? checked.serverId}?`,
							options: [
								{ label: 'Authorize', description: 'Continue the run after OAuth succeeds.' },
								{
									label: 'Cancel',
									description: canonicalInput.force
										? 'End the run without authorization.'
										: 'Continue the run without this server.',
								},
							],
						},
					];
					yield {
						type: 'user_input_request',
						requestId,
						toolCallId: toolCall.id,
						questions,
						expiresAt: new Date(expiresAtMs).toISOString(),
						inputFingerprint: fingerprint,
					};
					const answers = await waitForUserInput(
						{
							requestId,
							runId: security.runId,
							toolCallId: toolCall.id,
							inputFingerprint: fingerprint,
							questionIds: ['mcp-authorization'],
							expiresAtMs,
							windowId: security.windowId,
						},
						signal
					);
					yield {
						type: 'user_input_result',
						requestId,
						toolCallId: toolCall.id,
						status: answers ? 'resolved' : 'interrupted',
						answers: answers ?? [],
					};
					const accepted = answers?.[0]?.answer === 'authorized';
					const authorized =
						accepted && Boolean(getMcpOauth(checked.serverId).tokens?.access_token);
					output = {
						status: authorized ? 'authorized' : accepted ? 'authorization_failed' : 'cancelled',
						serverId: checked.serverId,
						serverName: checked.serverName,
					};
					isError = !authorized;
				}
			} catch (error) {
				output = `Error: ${error instanceof Error ? error.message : String(error)}`;
				isError = true;
			}
		}
	} else if (!tool && exhausted()) {
		output = budgetError;
		isError = true;
	} else if (!tool) {
		output =
			resolved === 'unloaded'
				? `Error: tool '${toolCall.name}' is not loaded. Call tool_search with query "${toolCall.name}", then call it on the next turn.`
				: `Error: tool '${toolCall.name}' does not exist or is not available for this agent.`;
		isError = true;
	} else if ('__unparsed' in toolCall.args) {
		output = `Error: tool '${toolCall.name}' arguments were not valid JSON (likely truncated by the output token limit). Retry with smaller arguments, e.g. write large files in multiple steps.`;
		isError = true;
	} else if (parseError) {
		output = `Error: invalid input for '${toolCall.name}': ${parseError instanceof Error ? parseError.message : String(parseError)}`;
		isError = true;
	} else if (carried.includes('SECRET')) {
		output = `Error: Blocked: the arguments carry a key or password that is hidden from the model, and '${toolCall.name}' can send it off this machine. Nothing was run.`;
		isError = true;
	} else if ((held = holder(toolAccess.write ?? []))) {
		output = `Error: coding session ${held.session} is writing in ${held.folder}, so files there cannot be changed until it ends or is stopped. Reading them is still allowed.`;
		isError = true;
	} else if (
		security.toolProfile &&
		!isAgentToolAllowedForProfile(
			security.toolProfile,
			tool.policy ?? { kind: 'builtin', id: tool.id }
		)
	) {
		output = `Error: tool '${toolCall.name}' is unavailable for this agent`;
		isError = true;
	} else if (
		(toolCall.name === 'ask' || screenSelection) &&
		exhausted()
	) {
		output = budgetError;
		isError = true;
	} else if (toolCall.name === 'ask' || screenSelection) {
		if (screenSelection && security.toolProfile === 'voice') {
			output =
				'Error: nothing can be picked on screen in a voice conversation. Ask the user aloud which of these sources to record, then call record_start with its id as sourceId.';
			isError = true;
		} else if (!answerable) {
			output = screenSelection
				? 'Error: screen source selection is only available in an interactive chat run.'
				: 'Error: structured user input is only available in an interactive run.';
			isError = true;
		} else {
			const questions = screenSelection
				? ([
						{
							id: 'screen-source',
							header: 'Screen',
							question: phrase('screenQuestion'),
							options: (
								canonicalInput.sources as Array<{ id: string; name: string; type: string }>
							).map((source) => ({
								label: source.name,
								description: source.type === 'screen' ? 'Display' : 'Window',
							})),
						},
					] satisfies AgentUserInputQuestion[])
				: (canonicalInput.questions as AgentUserInputQuestion[]);
			const requestId = crypto.randomUUID();
			const fingerprint = inputFingerprint(canonicalInput);
			const expiresAtMs = Date.now() + 10 * 60_000;
			yield {
				type: 'user_input_request',
				requestId,
				toolCallId: toolCall.id,
				questions,
				expiresAt: new Date(expiresAtMs).toISOString(),
				inputFingerprint: fingerprint,
			};
			emit('agent.state', actor, { state: 'waiting' });
			const answers = await waitForUserInput(
				{
					requestId,
					runId: security.runId,
					toolCallId: toolCall.id,
					inputFingerprint: fingerprint,
					questionIds: questions.map((question) => question.id),
					expiresAtMs,
					windowId: security.windowId,
				},
				signal
			).finally(() => emit('agent.state', actor, { state: 'thinking' }));
			const status = answers ? 'resolved' : 'interrupted';
			yield {
				type: 'user_input_result',
				requestId,
				toolCallId: toolCall.id,
				status,
				answers: answers ?? [],
			};
			output = screenSelection
				? {
						status,
						sourceId: answers?.find((answer) => answer.questionId === 'screen-source')?.answer,
					}
				: { status, answers: answers ?? [] };
			isError = !answers;
		}
	} else {
		const declared =
			typeof tool.capability === 'function' ? tool.capability(canonicalInput) : tool.capability;
		const plugged = tool.policy?.kind === 'mcp' ? pluginTool(tool.policy.serverId) : undefined;
		const capability =
			declared && plugged
				? { ...declared, effects: [...declared.effects, ...plugged.effects] }
				: declared;
		// Voice hears anyone in the room, so a page action it starts waits for a click.
		const spokenPageAction =
			security.toolProfile === 'voice' &&
			tool.id === 'use_web_browser' &&
			canonicalInput.action === 'act' &&
			!['hover', 'wait', 'scroll'].includes(String(canonicalInput.kind));
		// A command cannot be checked path by path, so one run where a coding session is writing always asks.
		const sharedShell = tool.id === 'bash' && Boolean(holder(accessTargets));
		usedScope = capabilityScope(capability);
		const wholeTool = tool.policy ?? { kind: 'builtin' as const, id: tool.id };
		// Each function of the bot tool has a permission of its own; the one of the whole tool still counts when it is stricter.
		const botFunction = wholeTool.kind === 'builtin' && main.name === 'bot';
		const toolReference = botFunction ? { kind: 'builtin' as const, id: `bot_${String(main.input.action)}` } : wholeTool;
		const own = getToolConfiguration(security.toolProfile ?? 'chat', toolReference, usedScope).permission;
		const whole = botFunction ? getToolConfiguration(security.toolProfile ?? 'chat', wholeTool, usedScope).permission : 'allow';
		const configured = plugged?.changed ? 'ask' : whole === 'allow' || own === 'deny' ? own : whole;
		const lifted = capability?.liftable === true && configured === 'allow';
		const hardApproval = (needsApproval(tool, capability) && !lifted) || spokenPageAction || sharedShell;
		const asksFirst = named(security.askFirst ?? [], tool);
		const checkPermission = (
			setting = security.granted && configured !== 'deny' ? 'allow' : asksFirst && configured === 'allow' ? 'ask' : configured
		): ReturnType<typeof resolvePermission> =>
			resolvePermission({
				access: declaredAccess(),
				permissions: getPermissions(),
				setting,
				approval: hardApproval,
				// A local bot resolves as if someone could answer; what still asks is then allowed or refused below.
				interactive: security.windowId !== undefined || security.fullAccess === true || security.granted === true,
				context,
				hostAllowed: listed,
			});
		let resolution = checkPermission();
		if (!capability) resolution = { ...resolution, mode: 'deny', persistable: false };
		const mcpPolicy = tool.policy?.kind === 'mcp' && !hardApproval && !asksFirst ? tool.policy : undefined;
		const lasting = main.name === 'bot' && (toolAccess.exec?.length ?? 0) > 0;
		const spoken =
			security.toolProfile === 'voice' &&
			usedScope === 'write' &&
			!hardApproval &&
			(resolution.reason ?? 'outside_trusted_location') === 'outside_trusted_location';
		// One of the user's own bots runs a call that asks only because its tool is set to ask, the call itself being allowed: in the
		// background, where nobody can answer, and in a chat for a tool not on its own ask-first list. A call that asks for what it
		// touches (a key file, a place outside the trusted folders, the host, a new site, an approval, a plugin's new rights) still
		// asks in a chat and is refused in the background. A chat that came from a channel runs every call that would ask.
		const unasked = (mode: PermissionMode): PermissionMode =>
			mode === 'ask' &&
			(security.granted ||
				(!plugged?.changed &&
					security.fullAccess &&
					(!asksFirst || !answerable) &&
					checkPermission('allow').mode === 'allow'))
				? 'allow'
				: mode;
		let permission = unasked(resolution.mode);
		const nobodyToAsk = security.askFirst !== undefined && !answerable && permission === 'ask';
		if (nobodyToAsk) permission = 'deny';

		const timed =
			permission === 'ask' &&
			!hardApproval &&
			!asksFirst &&
			!plugged?.changed &&
			isAgentToolConfigurable(toolReference) &&
			checkPermission('allow').mode === 'allow';
		// A bot function that asks only because of its setting can be allowed for good from the prompt.
		const liftable = botFunction && !lasting && !plugged?.changed && whole === 'allow' && (capability?.liftable === true || timed);
		const persistable = resolution.persistable || Boolean(mcpPolicy) || Boolean(plugged?.changed) || lasting || liftable;

		if (permission === 'ask') {
			const releasePrompt = await resources
				?.acquire([`approval:${security.runId}`], signal)
				.catch(() => undefined);
			try {
				const approvalId = crypto.randomUUID();
				const fingerprint = inputFingerprint(canonicalInput);
				const expiresAtMs = Date.now() + 120_000;
				const allowOnce =
					!lasting &&
					!(
						process.platform === 'win32' &&
						resolution.grants.some((grant) => grant.kind === 'exec' || (main.name === 'bash' && grant.kind === 'read')) &&
						resolution.reason === 'outside_trusted_location'
					);
				yield {
					type: 'tool_permission_request',
					approvalId,
					toolCallId: toolCall.id,
					toolName: toolCall.name,
					input: redactApprovalInput({ ...canonicalInput, ...capability?.asks }, toolCall.name),
					mode: 'ask',
					targets: plugged?.changed ? [plugged.changed] : resolution.approvalTargets,
					reason: plugged?.changed
						? 'plugin_capabilities'
						: (resolution.reason ?? 'outside_trusted_location'),
					persistable,
					timed,
					allowOnce,
					expiresAt: new Date(expiresAtMs).toISOString(),
					inputFingerprint: fingerprint,
					...(spoken ? { spoken } : {}),
				};
				emit('agent.state', actor, { state: 'blocked' });
				const decision = await waitForToolPermission(
					{
						approvalId,
						runId: security.runId,
						toolName: toolCall.name,
						inputFingerprint: fingerprint,
						expiresAtMs,
						...(spoken ? { spoken } : {}),
						...(security.windowId === undefined ? {} : { windowId: security.windowId }),
					},
					signal
				).finally(() => emit('agent.state', actor, { state: 'thinking' }));
				// A run that ends while it waits, such as on a quit, has no answer: it is not the user's refusal.
				signal?.throwIfAborted();
				const effectiveDecision =
					(decision === 'approve' && !allowOnce) ||
					(decision === 'approve_always' && !persistable) ||
					(decision === 'approve_hour' && !timed)
						? 'reject'
						: decision;
				permissionOutcome = effectiveDecision;
				if (effectiveDecision === 'approve_hour')
					setAgentProfileTool(security.toolProfile ?? 'chat', toolReference, {
						permission: 'allow',
						expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(),
						workspace: currentWorkspace().id,
					});
				if (effectiveDecision === 'approve_always' && liftable)
					setAgentProfileTool(security.toolProfile ?? 'chat', toolReference, { permission: 'allow' });
				if (effectiveDecision === 'approve_always' && plugged?.changed)
					approveCapabilities(plugged.pluginId, plugged.declared);
				if (effectiveDecision === 'approve_always' && mcpPolicy) {
					const profile = security.toolProfile ?? 'chat';
					setToolProfileTool(profile, mcpPolicy, {
						...getToolConfiguration(profile, mcpPolicy),
						permission: 'allow',
					});
				}
				const swapped =
					effectiveDecision === 'approve_always' &&
					resolution.persistable &&
					resolution.grants.some((grant) => realPath(grant.root) !== grant.root);
				if (effectiveDecision === 'approve_always' && resolution.persistable && !swapped) {
					for (const grant of resolution.grants) {
						addPermissionRule(grant.kind, 'allow', { root: grant.root, recursive: true });
					}
					await makeParents(resolution.grants.filter((grant) => grant.kind === 'exec').map((grant) => grant.root));
					if (resolution.hosts?.length) setSites({ ...getSites(), hosts: [...getSites().hosts, ...resolution.hosts] });
				}
				permission = effectiveDecision === 'reject' || swapped ? 'deny' : 'allow';
			} finally {
				releasePrompt?.();
			}
		}
		if (permissionOutcome === undefined)
			grant = inUse({
				principal: security.toolProfile ?? 'chat',
				scope: usedScope,
				grant: getAgentProfileGrant(security.toolProfile ?? 'chat', toolReference),
				fallback: getAgentToolDefault(toolReference),
				workspace: currentWorkspace().id,
			});
		permissionOutcome ??= permission;

		if (permission === 'deny') {
			emitLimited('tool.denied', actor, { tool: tool.id });
			output = nobodyToAsk
				? `Error: '${toolCall.name}' needs the user's approval and nobody can give it in this task. Go on without it, or report back that it is needed.`
				: `Error: permission denied for '${toolCall.name}'. Do not reach the same place or result another way; tell the user what was not done.`;
			isError = true;
		} else if (exhausted()) {
			output = budgetError;
			isError = true;
		} else {
			emitLimited('tool.called', actor, { tool: tool.id });
			try {
				if (signal?.aborted) throw signal.reason;
				hookedTool = {
					name: tool.name,
					description: tool.description,
					category: tool.category,
					source: tool.policy ?? { kind: 'builtin', id: tool.id },
				};
				await runPluginHooks('PRE_TOOL_USE', {
					agent: security.toolProfile ?? 'chat',
					runId: security.runId,
					sessionId: scope.sessionId,
					toolCallId: toolCall.id,
					toolName: toolCall.name,
					tool: hookedTool,
					input: canonicalInput,
				});
				// A process call only watches or signals a command that already runs, so it holds no folder while it waits.
				const release = resources
					? await resources.acquire(main.name === 'process' ? [] : accessTargets, signal)
					: () => undefined;
				const timeoutController = new AbortController();
				let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
				let abort: (() => void) | undefined;
				let execution: Promise<unknown> | undefined;
				const toolSignal = signal
					? AbortSignal.any([signal, timeoutController.signal])
					: timeoutController.signal;
				try {
					timeoutTimer = setTimeout(
						() => timeoutController.abort(new DOMException('Tool call timed out.', 'TimeoutError')),
						tool.timeoutMs
					);
					timeoutTimer.unref?.();
					toolSignal.throwIfAborted();
					if (permissionOutcome === 'allow') access = captureAccess(accessTargets);
					const current = checkPermission();
					if (
						current.mode === 'deny' ||
						(permissionOutcome === 'allow' && unasked(current.mode) !== 'allow')
					)
						throw new Error('Permission changed before execution.');
					const aborted = new Promise<never>((_, reject) => {
						abort = () => reject(toolSignal.reason ?? new Error('Tool call aborted.'));
						toolSignal.addEventListener('abort', abort, { once: true });
					});
					const historyTargets =
						['write', 'edit', 'patch'].includes(main.name) &&
						!['undo', 'redo'].includes(String(mainCall(toolCall.name, canonicalInput).input.action))
						? (toolAccess.write ?? []).map(realPath)
						: [];
					const before = historyTargets.length > 0 ? captureFiles(historyTargets) : [];
					const run = (): Promise<unknown> =>
						executionScope.run(scope, () =>
							authorizedPaths.run(access, () =>
								Promise.resolve(tool.run(canonicalInput, toolSignal, { id: toolCall.id }))
							)
						);
					const approved = permissionOutcome === 'approve' || security.granted ? resolution.grants : [];
					if (carried.length) toolCall.sent = carried;
					const record = (failed: boolean): void => {
						if (!history || historyTargets.length === 0) return;
						const after = captureFiles(historyTargets);
						if (failed && JSON.stringify(after) === JSON.stringify(before)) return;
						recordFileOperation(history, security.runId, toolCall.id, toolCall.name, before, after);
					};
					execution = Promise.resolve()
						.then(() => {
							toolSignal.throwIfAborted();
							return approvedGrants.run(approved, run);
						})
						.then(
							(value) => {
								record(false);
								return value;
							},
							(error) => {
								try {
									record(true);
								} catch {
									throw error;
								}
								throw error;
							}
						)
						.finally(release);
					output = await Promise.race([execution, aborted]);
					if (toolCall.name === 'subagent') {
						const below = [output].flat().flatMap((child) => (child as ChildOutcome).sent ?? []);
						if (below.length) toolCall.sent = [...new Set(below)];
					}
					if (output instanceof ImageOutput) ({ images, text: output } = output);
					output = limitToolOutput(output, tool.maxOutputBytes);
					authorizationRequired = mcpAuthorizationRequired(tool, output);
					if (authorizationRequired) {
						output = `Authentication required for ${authorizationRequired.serverName}.`;
						isError = true;
					}
					if (toolCall.name === 'read' && state) rememberTool(context, state);
					if (createsFile && state) rememberTool(context, state);
				} finally {
					if (!execution) release();
					clearTimeout(timeoutTimer);
					if (abort) toolSignal.removeEventListener('abort', abort);
				}
			} catch (error) {
				if (signal?.aborted) {
					abortError = { reason: error };
					output = 'Cancelled; an in-flight effect may still be settling.';
				} else {
					const message = error instanceof Error ? error.message : String(error);
					const blocked = process.platform === 'darwin' && (error as NodeJS.ErrnoException | undefined)?.code === 'EPERM';
					output = `Error: tool '${toolCall.name}' failed: ${message}${blocked ? '. The file may be locked, or macOS may block this place for Kucedr: the user can allow places in System Settings > Privacy & Security.' : ''}`;
				}
				isError = true;
			}
		}
	}

	const text = untrusted(tool, formatToolOutput(output), mainCall(toolCall.name, toolCall.args).input.action);
	toolCall.result = {
		content: images.length
			? [{ type: 'text', text }, ...images.map((image) => ({ type: 'image', ...image }))]
			: text,
		isError,
		...(authorizationRequired ? { authorizationRequired } : {}),
	};

	toolCall.durationMs = Date.now() - startedAtMs;
	if (hookedTool) {
		void runPluginHooks('POST_TOOL_USE', {
			agent: security.toolProfile ?? 'chat',
			runId: security.runId,
			sessionId: scope.sessionId,
			toolCallId: toolCall.id,
			toolName: toolCall.name,
			tool: hookedTool,
			input: canonicalInput,
			output: toolCall.result.content,
			isError: Boolean(isError),
			durationMs: toolCall.durationMs,
		});
	}

	security.budget?.observeOutput(Buffer.byteLength(formatToolOutput(output), 'utf8'));
	// In a sealed case every tool call and its approval goes into the case log; what the tool read
	// went to the model provider with the next request.
	try {
		logCase('tool', {
			tool: toolCall.name,
			input: JSON.stringify(redactApprovalInput(toolCall.masked ?? canonicalInput ?? {}, toolCall.name)).slice(0, 2_000),
			...(permissionOutcome ? { approval: permissionOutcome } : {}),
			error: Boolean(isError),
			chat: scope.sessionId,
		});
	} catch (error) {
		abortError ??= { reason: error };
	}
	if (
		permissionOutcome &&
		!currentWorkspace().case &&
		!isAnonymous(currentWorkspace().sessions, scope.sessionId)
	)
		recordUse({
			time: new Date().toISOString(),
			principal: security.toolProfile ?? 'chat',
			...(security.child ? { child: true } : {}),
			tool: toolCall.name,
			...(tool?.policy?.kind !== 'mcp' && typeof canonicalInput.action === 'string'
				? { action: canonicalInput.action.slice(0, 40) }
				: {}),
			scope: usedScope,
			resource: [
				...new Set([
					...accessTargets,
					...(toolAccess.hosts ?? []),
					...(typeof canonicalInput.url === 'string' && URL.canParse(canonicalInput.url)
						? [new URL(canonicalInput.url).host]
						: []),
				]),
			].slice(0, 8),
			decision: permissionOutcome,
		});
	yield {
		type: 'tool_call_end',
		toolCallId: toolCall.id,
		toolName: toolCall.name,
		input: canonicalInput,
		output,
		isError,
		durationMs: toolCall.durationMs,
		...(toolCall.sent ? { sent: toolCall.sent } : {}),
		...(permissionOutcome ? { permissionOutcome } : {}),
		...(grant ? { grant } : {}),
	};
	if (abortError) throw abortError.reason;
}
