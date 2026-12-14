import { useCallback, useState } from 'react';
import type { PromptInputVoiceMode } from '@/components/ui/prompt-input';
import { useChatMode, type ChatMode } from '@/contexts/chat-mode';
import type { VoiceButtonMode } from './useVoiceButtonMode';

// Whether the prompt is typed in or dictated into, for the chat and its prompt.
export function useVoiceMode() {
	const { mode, setMode } = useChatMode();
	const [voiceMode, setVoiceMode] = useState<PromptInputVoiceMode | null>(null);
	const [activeDictationMode, setActiveDictationMode] = useState<VoiceButtonMode | null>(null);
	const updateMode = useCallback(
		(nextMode: ChatMode): void => {
			if (nextMode === 'chat') {
				setActiveDictationMode(null);
				setVoiceMode(null);
			}
			setMode(nextMode);
		},
		[setMode]
	);
	return { mode, setMode, voiceMode, setVoiceMode, activeDictationMode, setActiveDictationMode, updateMode };
}
