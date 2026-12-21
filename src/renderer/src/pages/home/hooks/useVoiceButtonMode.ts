import { useEffect, useState } from 'react';
import { voiceButtonMode } from './mode';

export type VoiceButtonMode = 'dictate' | 'record' | 'disabled';

export function useVoiceButtonMode(model?: { providerId: string; modelId: string }): VoiceButtonMode {
	const [mode, setMode] = useState<VoiceButtonMode>('disabled');
	const providerId = model?.providerId;
	const modelId = model?.modelId;

	useEffect(() => {
		void voiceButtonMode(providerId && modelId ? { providerId, modelId } : undefined)
			.then(setMode)
			.catch(() => setMode('disabled'));
	}, [providerId, modelId]);

	return mode;
}
