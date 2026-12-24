import { phrase } from '../../../phrase';

export type InteractionContent = {
	type?: string;
	data?: string;
	mime_type?: string;
	text?: string;
	uri?: string;
};
type Interaction = {
	status?: string;
	error?: { message?: string };
	steps?: Array<{ type?: string; content?: InteractionContent[] }>;
};

export async function requestInteraction(
	provider: { name: string; apiKey: string; baseURL: string },
	body: Record<string, unknown>,
	errors: { auth: new (message: string) => Error; request: new (message: string) => Error },
	signal?: AbortSignal
): Promise<InteractionContent[]> {
	const response = await fetch(`${provider.baseURL}/interactions`, {
		method: 'POST',
		signal,
		headers: { 'x-goog-api-key': provider.apiKey, 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});
	if (response.status === 401 || response.status === 403)
		throw new errors.auth(phrase('authFailed', { name: provider.name }));
	if (!response.ok)
		throw new errors.request(
			phrase('providerRequestFailed', { name: provider.name, status: response.status, value: await response.text() })
		);
	const interaction = (await response.json()) as Interaction;
	if (interaction.error || ['failed', 'cancelled', 'incomplete'].includes(interaction.status ?? ''))
		throw new errors.request(
			phrase('generationFailedWhy', { name: provider.name, message: interaction.error?.message ?? interaction.status ?? '' }).trim()
		);
	return (
		interaction.steps
			?.filter((step) => step.type === 'model_output')
			.flatMap((step) => step.content ?? []) ?? []
	);
}
