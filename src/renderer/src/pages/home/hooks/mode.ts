import { speechToTextApiTypes } from '@/lib/providers';
import type { VoiceButtonMode } from './useVoiceButtonMode';

export async function voiceButtonMode(): Promise<VoiceButtonMode> {
	const selection = await window.models.transcribe.getSelection();
	if (!selection?.model?.id) return 'disabled';
	const apiTypes = speechToTextApiTypes(selection.provider.id, selection.model.id);
	if (apiTypes.includes('stream')) return 'dictate';
	return apiTypes.includes('batch') ? 'record' : 'disabled';
}
