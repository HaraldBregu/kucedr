import { accountToken } from '../../../cloud/token';
import { createRealtimeSocket } from './client';
import type {
	RealtimeVoiceModelSpec,
	RealtimeVoiceProviderSpec,
	RealtimeVoiceSocket,
} from './realtime_voice_types';
import { REALTIME_CONNECT_TIMEOUT_MS } from './realtime_voice_types';
import { phrase } from '../../../phrase';

const OPENAI_URL = 'https://api.openai.com/v1';

// Kucedr account models: kucedr-ai mints a short-lived OpenAI key, the socket goes straight to
// OpenAI, and each response's usage goes back to kucedr-ai to be metered.
export async function createAccountRealtimeSocket(
	provider: RealtimeVoiceProviderSpec,
	model: RealtimeVoiceModelSpec
): Promise<RealtimeVoiceSocket> {
	const post = async (path: string, body: Record<string, unknown>, signal?: AbortSignal) => {
		const response = await fetch(`${model.url}/${path}`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${accountToken() ?? provider.apiKey}`,
				'content-type': 'application/json',
			},
			body: JSON.stringify({ model: model.id, ...body }),
			signal,
		});
		const result = (await response.json().catch(() => ({}))) as { error?: string; value?: string };
		if (!response.ok)
			throw new Error(result.error ?? phrase('accountRefused', { name: provider.name, name2: model.name, status: response.status }));
		return result;
	};
	const { value } = await post(
		'realtime/client_secrets',
		{},
		AbortSignal.timeout(REALTIME_CONNECT_TIMEOUT_MS)
	);
	if (!value) throw new Error(phrase('accountNoKey', { name: provider.name, name2: model.name }));
	const socket = createRealtimeSocket({ ...provider, apiKey: value }, { ...model, url: OPENAI_URL });
	socket.on('event', (event) => {
		if (event.type !== 'response.done' || !event.response?.usage) return;
		post('realtime/usage', { usage: event.response.usage }).catch((error: unknown) =>
			console.error('[realtime] usage not reported', error)
		);
	});
	return socket;
}
