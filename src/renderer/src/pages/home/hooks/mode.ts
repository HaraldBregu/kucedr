import { speechToTextApiTypes } from '@/lib/providers';
import type { VoiceButtonMode } from './useVoiceButtonMode';

// For the given model, or the one in Settings.
export async function voiceButtonMode(model?: { providerId: string; modelId: string }): Promise<VoiceButtonMode> {
	const selection = model ? undefined : await window.models.transcribe.getSelection();
	const providerId = model?.providerId ?? selection?.provider.id ?? '';
	const modelId = model?.modelId ?? selection?.model?.id ?? '';
	if (!modelId) return 'disabled';
	const apiTypes = speechToTextApiTypes(providerId, modelId);
	if (apiTypes.includes('stream')) return 'dictate';
	return apiTypes.includes('batch') ? 'record' : 'disabled';
}
