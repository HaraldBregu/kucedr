import { useEffect, useState } from 'react';
import { voiceButtonMode } from './mode';

export type VoiceButtonMode = 'dictate' | 'record' | 'disabled';

export function useVoiceButtonMode(): VoiceButtonMode {
	const [mode, setMode] = useState<VoiceButtonMode>('disabled');

	useEffect(() => {
		void voiceButtonMode()
			.then(setMode)
			.catch(() => setMode('disabled'));
	}, []);

	return mode;
}
