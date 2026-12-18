import { lazy } from 'react';

export const VoiceVisual = lazy(async () => ({
	default: (await import('./voice-agent-visual')).VoiceAgentVisual,
}));
