import { isAgentToolAllowedForProfile } from '../../../shared/agent_tools';
import { normalizeProviderId } from '../../../shared/provider_types';
import { RealtimeVoiceChannels } from '../../../shared/ipc_channels_definitions';
import type { Agent } from '../agent';
import { builtinTools } from '../runner/run_builtin_tools';
import { filterProfileTools, filterTools } from '../runner/run_tools';
import { buildSystemPrompt, buildWorkspaceContext } from '../system';
import { addSpecialistPrompt } from '../system/specialist';
import { activeSpecialist } from '../../specialists/active';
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
import { chatRoute } from '../chat_route';
import { sessionModel } from '../session/session_session_model';
import { RealtimeVoiceManager } from './manager';
import { confirmTool } from './confirm';

export function createRealtimeVoiceManager(agent: Agent, eventBus: EventBus): RealtimeVoiceManager {
	const manager = new RealtimeVoiceManager({
		createAdapter: (provider, model) => voice(buildRealtimeVoiceAdapter(provider, model)),
		resources: agent.resources,
		continueAsText: (voiceSessionId) =>
			continueSessionAsText(voiceSessionId, agent.config.workspace.sessions),
		memoryContext: (query) => agent.memory?.context(query) ?? Promise.resolve(''),
		createConversation: (chatSessionId, modelId) =>
			realtimeVoiceConversationFactory(
				agent.config,
				agent.sessions,
				agent.memory,
				chatRoute(chatSessionId ? sessionModel(agent.config.workspace.sessions, chatSessionId) : undefined)
			)(chatSessionId, modelId),
		emit: (windowId, event) => {
			eventBus.sendTo(windowId, RealtimeVoiceChannels.sessionEvent, event);
		},
		resolveConfiguration: async () => {
			const configuredProviderId = getProviderId('realtimeVoice');
			const providerId = normalizeProviderId(
				configuredProviderId ?? defaultProviderId('realtime-voice') ?? ''
			);
			const provider = getProvider(providerId);
			const apiKey = provider?.apiKey.trim() ?? '';
			if (!apiKey) {
				throw new Error(
					`${provider?.name || providerId || 'Provider'} API key is required for realtime voice.`
				);
			}

			const models = loadModels().filter(
				(model) => model.provider.id === providerId && model.type === 'realtime-voice'
			);
			const configuredModelId = getModelId('realtimeVoice');
			const model = configuredModelId
				? models.find((candidate) => candidate.id === configuredModelId)
				: (models.find((candidate) => candidate.default) ?? models[0]);
			if (!model) throw new Error('Configured realtime voice model is not supported.');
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
			const specialist = activeSpecialist();
			const specialistTools = specialist?.manifest.requires?.tools;
			const tools = protocol.tools
				? filterTools(
						filterProfileTools(
							builtinTools(agent.sandbox, { ask: false, restricted: true }),
							'voice'
						).filter((tool) =>
							isAgentToolAllowedForProfile(
								'voice',
								tool.policy ?? { kind: 'builtin', id: tool.id }
							)
						),
						specialistTools?.allow,
						specialistTools?.deny
					).concat(confirmTool)
				: [];
			const instructions = addSpecialistPrompt(
				await buildSystemPrompt(agent.config, tools),
				specialist
			);
			const workspaceContext = await buildWorkspaceContext(agent.config, 'full');
			return {
				provider: {
					id: providerId,
					name: providerName,
					apiKey,
				},
				model: { id: model.id, name: model.name, url: model.url, metadata: model.metadata },
				modelId: model.id,
				options,
				voice,
				instructions,
				context: workspaceContext ? [{ role: 'user', text: workspaceContext }] : [],
				tools,
			};
		},
	});
	return manager;
}
