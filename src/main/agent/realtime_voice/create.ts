import { isAgentToolAllowedForProfile } from '../../../shared/agent_tools';
import { normalizeProviderId } from '../../../shared/provider_types';
import { RealtimeVoiceChannels } from '../../../shared/ipc_channels_definitions';
import type { Agent } from '../agent';
import { builtinTools } from '../runner/run_builtin_tools';
import { filterProfileTools } from '../runner/run_tools';
import { buildSystemPrompt } from '../system';
import type { EventBus } from '../../event_bus';
import { defaultProviderId, loadModels } from '../../models';
import {
	buildRealtimeVoiceAdapter,
	realtimeVoiceProtocol,
} from '../../models/adapters/realtime_voice';
import { getModelId, getOptions, getProviderId } from '../../models/selection';
import { voice } from '../../mask/voice';
import { getProvider } from '../../settings_store';
import { realtimeVoiceConversationFactory } from './conversation';
import { continueAsText as continueSessionAsText } from '../session';
import { isAnonymous } from '../session/session_is_anonymous';
import { chatRoute } from '../chat_route';
import { RealtimeVoiceManager } from './manager';
import { confirmTool } from './confirm';
import { phrase } from '../../phrase';

export function createRealtimeVoiceManager(agent: Agent, eventBus: EventBus): RealtimeVoiceManager {
	const manager = new RealtimeVoiceManager({
		createAdapter: (provider, model) => voice(buildRealtimeVoiceAdapter(provider, model)),
		resources: agent.resources,
		continueAsText: (voiceSessionId) =>
			continueSessionAsText(voiceSessionId, agent.config.workspace.sessions),
		memoryContext: async (query, chatSessionId) =>
			isAnonymous(agent.config.workspace.sessions, chatSessionId)
				? ''
				: ((await agent.memory?.context(query)) ?? ''),
		createConversation: (chatSessionId, modelId) =>
			realtimeVoiceConversationFactory(
				agent.config,
				agent.sessions,
				agent.memory,
				chatRoute(chatSessionId ? agent.getSessionModel(chatSessionId) : undefined)
			)(chatSessionId, modelId),
		emit: (windowId, event) => {
			eventBus.sendTo(windowId, RealtimeVoiceChannels.sessionEvent, event);
		},
		resolveConfiguration: async (chatSessionId) => {
			const configuredProviderId = getProviderId('realtimeVoice');
			const providerId = normalizeProviderId(
				configuredProviderId ?? defaultProviderId('realtime-voice') ?? ''
			);
			const provider = getProvider(providerId);
			const apiKey = provider?.apiKey.trim() ?? '';
			if (!apiKey) {
				throw new Error(
					phrase('voiceKeyRequired', { name: provider?.name || providerId || 'Provider' })
				);
			}

			const models = loadModels().filter(
				(model) => model.provider.id === providerId && model.type === 'realtime-voice'
			);
			const configuredModelId = getModelId('realtimeVoice');
			const model = configuredModelId
				? models.find((candidate) => candidate.id === configuredModelId)
				: (models.find((candidate) => candidate.default) ?? models[0]);
			if (!model) throw new Error(phrase('voiceModelUnsupported'));
			const providerName = provider?.name || model.provider.name;
			const protocol = realtimeVoiceProtocol(model, providerName);

			const options = { ...model.metadata?.requestDefaults, ...getOptions('realtimeVoice') };
			const configuredVoice = options.voice;
			const metadataVoice = model.metadata?.inputs.voice?.default;
			const voiceInput = model.metadata?.inputs.voice;
			const supportedVoices = (
				voiceInput?.enum ?? voiceInput?.oneOf?.map((choice) => choice.const) ?? []
			).filter(
				(value): value is string => typeof value === 'string'
			);
			const voice =
				typeof configuredVoice === 'string' &&
				configuredVoice.trim() &&
				supportedVoices.includes(configuredVoice.trim())
					? configuredVoice.trim()
					: typeof metadataVoice === 'string' &&
						  metadataVoice.trim() &&
						  supportedVoices.includes(metadataVoice.trim())
						? metadataVoice.trim()
						: (supportedVoices[0] ?? '');
			const anonymous = isAnonymous(agent.config.workspace.sessions, chatSessionId);
			const tools = protocol.tools
				? filterProfileTools(
						builtinTools(agent.sandbox, { ask: false }),
						'voice'
					)
						.filter(
							(tool) =>
								!(anonymous && tool.id === 'profile') &&
								isAgentToolAllowedForProfile('voice', tool.policy ?? { kind: 'builtin', id: tool.id })
						)
						.concat(confirmTool)
				: [];
			const instructions = await buildSystemPrompt(agent.config, tools);
			return {
				provider: {
					id: providerId,
					name: providerName,
					apiKey,
				},
				model: {
					id: model.id,
					name: model.name,
					url: model.url,
					metadata: model.metadata,
					authentication: model.authentication,
				},
				modelId: model.id,
				options,
				voice,
				instructions,
				tools,
			};
		},
	});
	return manager;
}
