import type { RealtimeVoiceModelSpec } from './realtime_voice_types';
import { phrase } from '../../../phrase';

export function realtimeVoiceSocketUrl(
	model: RealtimeVoiceModelSpec,
	options: Record<string, unknown> | undefined,
	providerName: string
): URL {
	const template = model.metadata?.socketUrl;
	if (!template) throw new Error(phrase('voiceNoSocket', { name: model.name, providerName }));
	return new URL(
		template.replace(/\{(\w+)\}/g, (_match, key: string) => {
			const input = model.metadata?.inputs[key];
			const option = options?.[key] ?? input?.default;
			const value = typeof option === 'string' ? option.trim() : '';
			if (!/^[a-z0-9][a-z0-9-]*$/i.test(value) || (input?.enum && !input.enum.includes(value)))
				throw new Error(
					phrase('voiceSetting', { providerName, title: input?.title ?? key })
				);
			return value;
		})
	);
}
