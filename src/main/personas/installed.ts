import type { ModelCapability } from '../../shared/model_types';
import type { PersonaModel, PersonaModelKind } from '../../shared/personas';
import { providerModels } from '../models';
import { getResolvedProvider } from '../settings_store';

const CAPABILITIES: Record<PersonaModelKind, ModelCapability> = {
	text: 'llm',
	voice: 'text-to-speech',
	transcribe: 'speech-to-text',
	realtime: 'speech-to-text',
	realtimeVoice: 'realtime-voice',
	image: 'text-to-image',
	sound: 'text-to-audio',
	video: 'text-to-video',
};

export function modelInstalled({ providerId, modelId, kind = 'text' }: PersonaModel): boolean {
	if (!getResolvedProvider(providerId)) return false;
	const listed = providerModels(providerId, CAPABILITIES[kind]);
	return listed.length === 0 || listed.some((model) => model.id === modelId);
}
